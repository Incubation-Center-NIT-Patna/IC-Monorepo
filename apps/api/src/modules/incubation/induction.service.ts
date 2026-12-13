import { prisma } from "@repo/database";
import type { Prisma, ApplicationStatus } from "@repo/database";
import { resolveUserRole } from "../../middleware/activity-logger";

export class InductionService {
  private async recordActivity(
    params: {
      actorId: string;
      actorName?: string | null;
      action: string;
      category: string;
      type: string;
      status?: string;
      details?: Prisma.InputJsonValue;
    },
    db: Prisma.TransactionClient | typeof prisma = prisma,
  ) {
    const [userRole, userRecord] = await Promise.all([
      resolveUserRole(params.actorId, db),
      params.actorName
        ? Promise.resolve(null)
        : db.user.findUnique({
            where: { id: params.actorId },
            select: { name: true, email: true },
          }),
    ]);

    const userName =
      params.actorName || userRecord?.name || userRecord?.email || "Administrator";

    await db.systemActivityLog.create({
      data: {
        userId: params.actorId,
        userName,
        userRole,
        action: params.action,
        category: params.category,
        type: params.type,
        status: params.status || "Completed",
        ...(params.details !== undefined ? { details: params.details } : {}),
        timestamp: new Date(),
      },
    });
  }
  /**
   * Get induction dashboard summary statistics
   */
  async getStatistics(teamId?: string, allowedTeamIds?: string[] | null) {
    const where: Prisma.ApplicationWhereInput = teamId
      ? { teamId }
      : allowedTeamIds
        ? { teamId: { in: allowedTeamIds } }
        : {};

    const interviewWhere: Prisma.InterviewWhereInput = teamId
      ? { round: { teamId } }
      : allowedTeamIds
        ? { round: { teamId: { in: allowedTeamIds } } }
        : {};

    const [total, pending, shortlisted, accepted, rejected, totalInterviews] =
      await Promise.all([
        prisma.application.count({ where }),
        prisma.application.count({ where: { ...where, currentStatus: "PENDING" } }),
        prisma.application.count({
          where: { ...where, currentStatus: "SHORTLISTED" },
        }),
        prisma.application.count({
          where: { ...where, currentStatus: "ACCEPTED" },
        }),
        prisma.application.count({
          where: { ...where, currentStatus: "REJECTED" },
        }),
        prisma.interview.count({
          where: interviewWhere,
        }),
      ]);

    return {
      total,
      pending,
      shortlisted,
      accepted,
      rejected,
      totalInterviews,
      // Map to frontend expected labels
      inReview: pending,
      interviewed: shortlisted,
      selected: accepted,
    };
  }

  /**
   * List candidate applications with search, filters, pagination
   */
  async listApplications(params: {
    page: number;
    limit: number;
    search?: string;
    teamId?: string;
    allowedTeamIds?: string[] | null;
    status?: "PENDING" | "SHORTLISTED" | "ACCEPTED" | "REJECTED";
    sortBy?: "createdAt" | "name" | "priority";
    sortOrder?: "asc" | "desc";
  }) {
    const {
      page,
      limit,
      search,
      teamId,
      allowedTeamIds,
      status,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = params;
    const skip = (page - 1) * limit;

    const where: Prisma.ApplicationWhereInput = {};

    if (teamId) {
      where.teamId = teamId;
    } else if (allowedTeamIds) {
      where.teamId = { in: allowedTeamIds };
    }

    if (status) {
      where.currentStatus = status;
    }

    if (search && search.trim()) {
      const term = search.trim();
      where.OR = [
        { candidate: { name: { contains: term, mode: "insensitive" } } },
        { candidate: { email: { contains: term, mode: "insensitive" } } },
        { candidate: { rollNumber: { contains: term, mode: "insensitive" } } },
        { candidate: { branch: { contains: term, mode: "insensitive" } } },
        { student: { name: { contains: term, mode: "insensitive" } } },
        { student: { email: { contains: term, mode: "insensitive" } } },
        { student: { phoneNumber: { contains: term } } },
        { team: { name: { contains: term, mode: "insensitive" } } },
      ];
    }

    const orderBy: Prisma.ApplicationOrderByWithRelationInput =
      sortBy === "name"
        ? { candidate: { name: sortOrder } }
        : sortBy === "priority"
        ? { priority: sortOrder }
        : { createdAt: sortOrder };

    const [applications, total] = await Promise.all([
      prisma.application.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          candidate: {
            select: {
              id: true,
              name: true,
              email: true,
              rollNumber: true,
              branch: true,
              phone: true,
              year: true,
              resumeUrl: true,
              linkedUserId: true,
              userCreatedAt: true,
              userCreatedById: true,
            },
          },
          student: {
            select: {
              id: true,
              name: true,
              email: true,
              phoneNumber: true,
              image: true,
              studentProfile: {
                select: {
                  rollNumber: true,
                  branch: true,
                  year: true,
                  resumeUrl: true,
                },
              },
            },
          },
          team: {
            select: {
              id: true,
              name: true,
            },
          },
          interviews: {
            select: {
              id: true,
              conductAt: true,
              interviewNotes: true,
              feedbackTags: true,
              recommendation: true,
              interviewer: { select: { id: true, name: true, email: true } },
              round: { select: { id: true, roundName: true, roundNumber: true } },
              interviewEvaluations: {
                select: {
                  rawScore: true,
                  parameter: {
                    select: {
                      id: true,
                      parameterName: true,
                      weighttage: true,
                    },
                  },
                },
              },
            },
            orderBy: { conductAt: "desc" },
            take: 1,
          },
        },
      }),
      prisma.application.count({ where }),
    ]);

    // Format for frontend convenience
    const formatted = applications.map((app) => {
      const latestInterview = app.interviews[0] || null;
      let calculatedScore = 0;
      let hasScores = false;

      if (latestInterview && latestInterview.interviewEvaluations.length > 0) {
        let weightedSum = 0;
        let totalWeight = 0;
        latestInterview.interviewEvaluations.forEach((ie) => {
          const weight = ie.parameter.weighttage || 1;
          weightedSum += ie.rawScore * weight;
          totalWeight += weight;
        });
        if (totalWeight > 0) {
          calculatedScore = Math.round((weightedSum / totalWeight / 5.0) * 100);
          hasScores = true;
        }
      }

      const candName = app.candidate?.name || app.student?.name || "Unnamed Candidate";
      const candEmail = app.candidate?.email || app.student?.email || "";
      const candPhone = app.candidate?.phone || app.student?.phoneNumber || "";
      const candRollNo = app.candidate?.rollNumber || app.student?.studentProfile?.rollNumber || "N/A";
      const candBranch = app.candidate?.branch || app.student?.studentProfile?.branch || "General";
      const isUserCreated = Boolean(app.candidate?.linkedUserId || app.studentId);

      return {
        id: app.id,
        applicationId: app.id,
        candidateId: app.candidate?.id || null,
        studentId: app.student?.id || app.candidate?.linkedUserId || null,
        name: candName,
        email: candEmail,
        phoneNumber: candPhone,
        rollNo: candRollNo,
        branch: candBranch,
        domain: app.team.name,
        teamId: app.team.id,
        priority: app.priority,
        isUserCreated,
        linkedUserId: app.candidate?.linkedUserId || app.studentId || null,
        userCreatedAt: app.candidate?.userCreatedAt || null,
        userCreatedById: app.candidate?.userCreatedById || null,
        status:
          app.currentStatus === "ACCEPTED"
            ? "Selected"
            : app.currentStatus === "SHORTLISTED"
            ? "Interviewed"
            : app.currentStatus === "REJECTED"
            ? "Rejected"
            : "In Review",
        rawStatus: app.currentStatus,
        score: hasScores ? calculatedScore : 0,
        evaluator: latestInterview?.interviewer?.name || "Pending Evaluation",
        evaluatorId: latestInterview?.interviewer?.id || null,
        activeInterviewId: latestInterview?.id || null,
        notes: latestInterview?.interviewNotes || "",
        selectedTags: latestInterview?.feedbackTags || [],
        recommendation: latestInterview?.recommendation || null,
        submittedAt: app.createdAt.toISOString(),
      };
    });

    return {
      candidates: formatted,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single application details
   */
  async getApplicationById(id: string) {
    const application = await prisma.application.findUnique({
      where: { id },
      include: {
        candidate: true,
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
            image: true,
            studentProfile: true,
          },
        },
        team: {
          include: {
            interviewRounds: {
              where: { active: true },
              orderBy: { roundNumber: "asc" },
              include: {
                evaluationParameters: true,
              },
            },
          },
        },
        interviews: {
          include: {
            interviewer: {
              select: { id: true, name: true, email: true },
            },
            round: true,
            interviewEvaluations: {
              include: {
                parameter: true,
              },
            },
          },
          orderBy: { conductAt: "desc" },
        },
      },
    });

    if (!application) return null;

    return application;
  }

  /**
   * Update candidate application status
   */
  async updateApplicationStatus(
    id: string,
    status: "PENDING" | "SHORTLISTED" | "ACCEPTED" | "REJECTED",
    notes?: string,
    actorId?: string,
  ) {
    const existing = await prisma.application.findUnique({
      where: { id },
      include: {
        student: { select: { name: true } },
        candidate: { select: { name: true } },
      },
    });

    if (!existing) return null;

    const updated = await prisma.application.update({
      where: { id },
      data: { currentStatus: status },
    });

    if (actorId) {
      const candidateName = existing.student?.name || existing.candidate?.name || "Candidate";
      await this.recordActivity({
        actorId,
        action: `Updated application status for ${candidateName} to ${status}`,
        category: "Induction",
        type: "APPLICATION_STATUS_UPDATE",
        status: "Completed",
        details: {
          applicationId: id,
          previousStatus: existing.currentStatus,
          newStatus: status,
          candidateName,
          notes: notes || null,
        },
      });
    }

    return updated;
  }

  /**
   * Convert an ACCEPTED candidate into a system User account
   * Verified identity details are used, duplicate accounts are prevented,
   * and the candidate record is properly linked.
   */
  async createUserFromCandidate(
    applicationId: string,
    actor: { id: string; name?: string; role?: string }
  ) {
    const app = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        candidate: true,
        student: true,
        team: true,
      },
    });

    if (!app) {
      throw new Error("Application not found");
    }

    if (app.currentStatus !== "ACCEPTED") {
      throw new Error(
        "Candidate cannot be converted to a user: Application status must be ACCEPTED (Selected)."
      );
    }

    const candidateName = app.candidate?.name || app.student?.name || "Team Member";
    const candidateEmail = app.candidate?.email || app.student?.email;
    const candidatePhone = app.candidate?.phone || app.student?.phoneNumber;
    const candidateBranch = app.candidate?.branch || app.team?.name;

    if (!candidateEmail) {
      throw new Error("Candidate has no valid email address.");
    }

    const claimToken = crypto.randomUUID() + "-" + crypto.randomUUID();
    const claimTokenHash = await (async () => {
      const data = new TextEncoder().encode(claimToken);
      const digest = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    })();
    const claimTokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    return await prisma.$transaction(async (tx) => {
      // Check if user with this email already exists inside the transaction
      let targetUser = await tx.user.findFirst({
        where: { email: { equals: candidateEmail, mode: "insensitive" } },
      });

      if (!targetUser) {
        // Create the new User with emailVerified: false until candidate proves ownership
        targetUser = await tx.user.create({
          data: {
            id: crypto.randomUUID(),
            name: candidateName,
            email: candidateEmail,
            phoneNumber: candidatePhone || null,
            emailVerified: false,
            department: candidateBranch || null,
            creationSource: "induction",
          },
        });

        // Assign default "Member" role only
        const memberRole = await tx.role.findUnique({
          where: { name: "Member" },
        });

        if (memberRole) {
          await tx.userRole.create({
            data: {
              userId: targetUser.id,
              roleId: memberRole.id,
            },
          });
        }
      } else {
        await tx.user.update({
          where: { id: targetUser.id },
          data: {
            creationSource: targetUser.creationSource || "induction",
          },
        });
      }

      // Atomically link Candidate to User only if linkedUserId is still null
      if (app.candidate) {
        const linkResult = await tx.candidate.updateMany({
          where: { id: app.candidate.id, linkedUserId: null },
          data: {
            linkedUserId: targetUser.id,
            userCreatedById: actor.id,
            userCreatedAt: new Date(),
            claimTokenHash,
            claimTokenExpiresAt,
          },
        });
        if (linkResult.count === 0) {
          const err: any = new Error(
            "Candidate is already linked to an existing system User account.",
          );
          err.statusCode = 409;
          throw err;
        }
      }

      // Also ensure application links to User
      if (!app.studentId) {
        await tx.application.update({
          where: { id: app.id },
          data: { studentId: targetUser.id },
        });
      }

      await this.recordActivity(
        {
          actorId: actor.id,
          actorName: actor.name,
          action: `Created system User account for selected candidate: ${candidateName} (${candidateEmail})`,
          category: "Induction",
          type: "user-action",
          status: "Completed",
        },
        tx,
      );

      return {
        user: targetUser,
        claimRequired: !targetUser.emailVerified,
        claimToken: !targetUser.emailVerified ? claimToken : undefined,
      };
    });
  }

  /**
   * List interviews
   */
  async listInterviews(filters: {
    applicationId?: string;
    interviewerId?: string;
    roundId?: string;
  }) {
    const where: Prisma.InterviewWhereInput = {};
    if (filters.applicationId) where.applicationId = filters.applicationId;
    if (filters.interviewerId) where.InterviewerId = filters.interviewerId;
    if (filters.roundId) where.roundId = filters.roundId;

    return prisma.interview.findMany({
      where,
      include: {
        application: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                email: true,
                studentProfile: true,
              },
            },
            team: { select: { id: true, name: true } },
          },
        },
        interviewer: { select: { id: true, name: true, email: true } },
        round: {
          include: {
            evaluationParameters: true,
          },
        },
        interviewEvaluations: {
          include: { parameter: true },
        },
      },
      orderBy: { conductAt: "desc" },
    });
  }

  /**
   * Get single interview details with parameters and existing evaluations
   */
  async getInterviewById(id: string) {
    return prisma.interview.findUnique({
      where: { id },
      include: {
        application: {
          include: {
            student: {
              select: {
                id: true,
                name: true,
                email: true,
                phoneNumber: true,
                studentProfile: true,
              },
            },
            team: true,
          },
        },
        interviewer: { select: { id: true, name: true, email: true } },
        round: {
          include: {
            evaluationParameters: true,
          },
        },
        interviewEvaluations: {
          include: { parameter: true },
        },
      },
    });
  }

  /**
   * Assign an interviewer to an application round
   */
  async assignInterviewer(
    data: {
      applicationId: string;
      roundId: string;
      interviewerId: string;
      conductAt?: Date;
      notes?: string;
    },
    actorId: string,
  ) {
    const { applicationId, roundId, interviewerId, conductAt, notes } = data;

    // Check application and round existence
    const [application, round, interviewer] = await Promise.all([
      prisma.application.findUnique({
        where: { id: applicationId },
        include: {
          student: { select: { name: true } },
          candidate: { select: { name: true } },
        },
      }),
      prisma.interviewRound.findUnique({ where: { id: roundId } }),
      prisma.user.findUnique({ where: { id: interviewerId } }),
    ]);

    if (!application) throw new Error("Application not found");
    if (!round) throw new Error("Interview round not found");
    if (!interviewer) throw new Error("Interviewer user not found");

    const interview = await prisma.interview.create({
      data: {
        applicationId,
        roundId,
        InterviewerId: interviewerId,
        conductAt: conductAt || new Date(),
        interviewNotes: notes || null,
      },
      include: {
        interviewer: { select: { id: true, name: true, email: true } },
        round: true,
      },
    });

    await this.recordActivity({
      actorId,
      action: `Assigned ${interviewer.name || interviewer.email} to ${round.roundName} for ${application.candidate?.name || application.student?.name || "Candidate"}`,
      category: "Evaluation",
      type: "INTERVIEWER_ASSIGNED",
      details: {
        interviewId: interview.id,
        applicationId,
        candidateName: application.candidate?.name || application.student?.name || "Candidate",
        roundName: round.roundName,
        interviewerName: interviewer.name,
      },
    });

    return interview;
  }

  /**
   * Submit or save evaluation scores for an interview
   */
  async submitEvaluation(
    interviewId: string,
    data: {
      scores: Array<{ parameterId: string; rawScore: number }>;
      notes?: string;
      feedbackTags?: string[];
      recommendation?: string;
      isFinal?: boolean;
    },
    actorId: string,
  ) {
    const { scores, notes, feedbackTags = [], recommendation, isFinal = false } = data;

    const interview = await prisma.interview.findUnique({
      where: { id: interviewId },
      include: {
        application: {
          include: {
            student: { select: { name: true } },
            candidate: { select: { name: true } },
          },
        },
        round: true,
      },
    });

    if (!interview) throw new Error("Interview not found");

    // Execute atomic update
    const result = await prisma.$transaction(async (tx) => {
      // 1. Update Interview remarks and feedback tags
      const updatedInterview = await tx.interview.update({
        where: { id: interviewId },
        data: {
          interviewNotes: notes !== undefined ? notes : interview.interviewNotes,
          feedbackTags,
          recommendation: recommendation || null,
        },
      });

      // 2. Upsert parameter evaluations (reject unknown parameterIds)
      const evaluationResults = [];

      for (const item of scores) {
        const param = await tx.evaluationParameter.findFirst({
          where: {
            id: item.parameterId,
            roundId: interview.roundId,
          },
        });

        if (!param) {
          throw new Error(`Unknown evaluation parameter: ${item.parameterId}`);
        }

        const evalRecord = await tx.interviewEvaluation.upsert({
          where: {
            interviewId_parameterId: {
              interviewId,
              parameterId: param.id,
            },
          },
          update: { rawScore: item.rawScore },
          create: {
            interviewId,
            parameterId: param.id,
            rawScore: item.rawScore,
          },
          include: { parameter: true },
        });
        evaluationResults.push(evalRecord);
      }

      // 3. Compute weighted aggregate score using configured scoring_scale
      const scoringSetting = await tx.systemSetting.findUnique({
        where: { key: "scoring_scale" },
        select: { value: true },
      });
      const scaleVal = (scoringSetting?.value as Record<string, any>) || {};
      const maxScore = Number(scaleVal.maxScore) > 0 ? Number(scaleVal.maxScore) : 5;
      const selectionThreshold = Number.isFinite(Number(scaleVal.selectionThreshold))
        ? Number(scaleVal.selectionThreshold)
        : 80;
      const shortlistThreshold = Number.isFinite(Number(scaleVal.shortlistThreshold))
        ? Number(scaleVal.shortlistThreshold)
        : 60;

      let weightedSum = 0;
      let totalWeight = 0;
      evaluationResults.forEach((er) => {
        const weight = er.parameter.weighttage || 1;
        weightedSum += er.rawScore * weight;
        totalWeight += weight;
      });
      const avgScore = totalWeight > 0 ? weightedSum / totalWeight : 0;
      const percentageScore = Math.round((avgScore / maxScore) * 100);

      // 4. If finalized, automatically update Application status
      let nextStatus: ApplicationStatus | undefined;
      if (isFinal) {
        nextStatus =
          percentageScore >= selectionThreshold
            ? "ACCEPTED"
            : percentageScore >= shortlistThreshold
              ? "SHORTLISTED"
              : "REJECTED";
        await tx.application.update({
          where: { id: interview.applicationId },
          data: { currentStatus: nextStatus },
        });
      }

      // 5. Append audit log
      const candidateName =
        interview.application.candidate?.name ||
        interview.application.student?.name ||
        "Candidate";
      await this.recordActivity(
        {
          actorId,
          action: isFinal
            ? `Submitted evaluation for ${candidateName} (${percentageScore}/100)`
            : `Saved evaluation draft for ${candidateName} (${percentageScore}/100)`,
          category: "Evaluation",
          type: isFinal ? "EVALUATION_SUBMITTED" : "EVALUATION_DRAFT_SAVED",
          status: isFinal ? "Completed" : "Saved",
          details: {
            interviewId,
            candidateName,
            roundName: interview.round.roundName,
            aggregatePercentage: percentageScore,
            isFinal,
            recommendation: recommendation || null,
          },
        },
        tx,
      );

      return {
        interview: updatedInterview,
        evaluations: evaluationResults,
        aggregateScore: avgScore.toFixed(2),
        percentageScore,
        ...(nextStatus ? { status: nextStatus } : {}),
      };
    });

    return result;
  }

  /**
   * List all teams (domains) with their interview rounds and criteria
   */
  async listTeamsWithRounds() {
    return prisma.team.findMany({
      orderBy: { name: "asc" },
      include: {
        interviewRounds: {
          orderBy: { roundNumber: "asc" },
          include: {
            evaluationParameters: {
              orderBy: { weighttage: "desc" },
            },
          },
        },
        _count: {
          select: {
            applications: true,
            members: true,
          },
        },
      },
    });
  }

  /**
   * Get rounds for a specific team
   */
  async getTeamRounds(teamId: string) {
    return prisma.interviewRound.findMany({
      where: { teamId },
      orderBy: { roundNumber: "asc" },
      include: {
        evaluationParameters: {
          orderBy: { weighttage: "desc" },
        },
      },
    });
  }

  /**
   * Create a new interview round for a team
   */
  async createRound(
    teamId: string,
    data: { roundName: string; roundNumber: number; duration?: number },
    actorId: string,
  ) {
    const round = await prisma.interviewRound.create({
      data: {
        teamId,
        roundName: data.roundName,
        roundNumber: data.roundNumber,
        duration: data.duration || 15,
        active: true,
      },
    });

    await this.recordActivity({
      actorId,
      action: `Created interview round "${data.roundName}"`,
      category: "Induction",
      type: "ROUND_CREATED",
      details: { roundId: round.id, teamId, roundName: data.roundName, roundNumber: data.roundNumber },
    });

    return round;
  }

  /**
   * Update an existing interview round
   */
  async updateRound(
    roundId: string,
    data: { roundName?: string; roundNumber?: number; duration?: number; active?: boolean },
    actorId: string,
  ) {
    const round = await prisma.interviewRound.update({
      where: { id: roundId },
      data,
    });

    await this.recordActivity({
      actorId,
      action: `Updated interview round "${round.roundName}"`,
      category: "Induction",
      type: "ROUND_UPDATED",
      details: { roundId: round.id, ...data },
    });

    return round;
  }

  /**
   * Delete or deactivate an interview round
   */
  async deleteRound(roundId: string, actorId: string) {
    const round = await prisma.interviewRound.update({
      where: { id: roundId },
      data: { active: false },
    });

    await this.recordActivity({
      actorId,
      action: `Deactivated interview round "${round.roundName}"`,
      category: "Induction",
      type: "ROUND_DEACTIVATED",
      details: { roundId: round.id, roundName: round.roundName },
    });

    return round;
  }

  /**
   * Batch save evaluation parameters for a round
   */
  async saveParameters(
    roundId: string,
    parameters: Array<{ id?: string; name: string; weight: number }>,
    actorId: string,
  ) {
    const round = await prisma.interviewRound.findUnique({ where: { id: roundId } });
    if (!round) throw new Error("Round not found");

    const totalWeight = parameters.reduce((sum, p) => sum + p.weight, 0);
    if (totalWeight !== 100) {
      throw new Error(`Parameter weights must sum to 100 (got ${totalWeight}).`);
    }

    const results = await prisma.$transaction(async (tx) => {
      const keptIds = parameters.map((p) => p.id).filter((id): id is string => Boolean(id));
      await tx.evaluationParameter.deleteMany({
        where: {
          roundId,
          ...(keptIds.length > 0 ? { id: { notIn: keptIds } } : {}),
        },
      });

      const savedParams = [];
      for (const param of parameters) {
        if (param.id) {
          const updated = await tx.evaluationParameter.upsert({
            where: { id: param.id },
            update: {
              parameterName: param.name,
              weighttage: param.weight,
            },
            create: {
              id: param.id,
              roundId,
              parameterName: param.name,
              weighttage: param.weight,
            },
          });
          savedParams.push(updated);
        } else {
          const created = await tx.evaluationParameter.create({
            data: {
              roundId,
              parameterName: param.name,
              weighttage: param.weight,
            },
          });
          savedParams.push(created);
        }
      }

      await this.recordActivity(
        {
          actorId,
          action: `Configured ${savedParams.length} evaluation parameter(s) for "${round.roundName}"`,
          category: "Induction",
          type: "PARAMETERS_CONFIGURED",
          details: { roundId, roundName: round.roundName, parameterCount: savedParams.length },
        },
        tx,
      );

      return savedParams.map((p) => ({
        id: p.id,
        name: p.parameterName,
        weight: p.weighttage,
      }));
    });

    return results;
  }

  /**
   * Delete an evaluation parameter
   */
  async deleteParameter(parameterId: string, actorId: string) {
    const param = await prisma.evaluationParameter.delete({
      where: { id: parameterId },
    });

    await this.recordActivity({
      actorId,
      action: `Deleted evaluation parameter "${param.parameterName}"`,
      category: "Induction",
      type: "PARAMETER_DELETED",
      details: { parameterId, parameterName: param.parameterName },
    });

    return param;
  }

  /**
   * List persistent induction activity logs from the unified SystemActivityLog trail
   */
  async listActivityLogs(params: {
    page?: number;
    limit?: number;
    action?: string;
  }) {
    const page = params.page || 1;
    const limit = params.limit || 50;
    const skip = (page - 1) * limit;

    const where: Prisma.SystemActivityLogWhereInput = {
      category: { in: ["Induction", "Evaluation"] },
    };
    if (params.action) {
      where.type = params.action;
    }

    const [logs, total] = await Promise.all([
      prisma.systemActivityLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { timestamp: "desc" },
        select: {
          id: true,
          userName: true,
          userRole: true,
          action: true,
          category: true,
          type: true,
          status: true,
          details: true,
          timestamp: true,
        },
      }),
      prisma.systemActivityLog.count({ where }),
    ]);

    const formatted = logs.map((log) => ({
      id: log.id,
      user: log.userName,
      role: log.userRole,
      action: log.action,
      category: log.category,
      type: log.type,
      timestamp: log.timestamp.toISOString(),
      status: log.status,
      details: log.details,
    }));

    return {
      logs: formatted,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * List induction accounts (interviewers, evaluators, reviewers)
   */
  async listInductionAccounts() {
    return prisma.inductionAccount.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, email: true, phoneNumber: true, image: true },
        },
        team: {
          select: { id: true, name: true },
        },
        createdBy: {
          select: { id: true, name: true },
        },
      },
    });
  }

  /**
   * Create an induction account profile for an existing User
   */
  async createInductionAccount(
    data: {
      userId: string;
      type: "INTERVIEWER" | "EVALUATOR" | "TEAM_COORDINATOR" | "INDUCTION_VOLUNTEER" | "REVIEWER";
      teamId?: string;
      metadata?: Record<string, any>;
    },
    actorId: string,
  ) {
    const { userId, type, teamId, metadata } = data;

    const existingUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!existingUser) throw new Error("User does not exist");

    const account = await prisma.inductionAccount.create({
      data: {
        userId,
        type,
        teamId: teamId || null,
        metadata: metadata || {},
        createdById: actorId,
        status: "ACTIVE",
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        team: true,
      },
    });

    await this.recordActivity({
      actorId,
      action: `Created ${type} induction account for ${existingUser.name || existingUser.email}`,
      category: "Induction",
      type: "INDUCTION_ACCOUNT_CREATED",
      details: { accountId: account.id, targetUserName: existingUser.name, accountType: type },
    });

    return account;
  }

  /**
   * Update an induction account
   */
  async updateInductionAccount(
    id: string,
    data: {
      type?: "INTERVIEWER" | "EVALUATOR" | "TEAM_COORDINATOR" | "INDUCTION_VOLUNTEER" | "REVIEWER";
      status?: "ACTIVE" | "INACTIVE" | "PENDING";
      teamId?: string | null;
      metadata?: Record<string, any>;
    },
    actorId: string,
  ) {
    const updated = await prisma.inductionAccount.update({
      where: { id },
      data,
      include: {
        user: { select: { id: true, name: true, email: true } },
        team: true,
      },
    });

    await this.recordActivity({
      actorId,
      action: `Updated induction account ${id}`,
      category: "Induction",
      type: "INDUCTION_ACCOUNT_UPDATED",
      details: { accountId: id, ...data },
    });

    return updated;
  }
}

export const inductionService = new InductionService();


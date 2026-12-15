import { prisma, Prisma } from "@repo/database";
import { isAllowedGoogleEmail } from "@repo/auth/server";
import { isCanonicalSuperAdminRole } from "@repo/rbac";
import {
  canManageTeamMember,
  getPositionRank,
  getPositionRole,
  getVisibleActivityLogScope,
  hasPermission,
  hasSystemRole,
  isSystemPrivileged,
} from "../../middleware/team-rbac";
import { permissionService } from "../../rbac";
import type {
  AddMembersInput,
  CreateAndAddMemberInput,
  CreateTeamInput,
  UpdateMemberPositionInput,
  UpdateTeamInput,
} from "./teams.schemas";

export class TeamsServiceError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Replaces team-scoped `TeamMemberPermission` rows for `(teamId, userId)`
 * derived from the selected non-Super-Admin role IDs.
 * Never mutates global `UserRole` or other teams' permissions.
 */
async function syncTeamMemberRolePermissions(
  tx: Prisma.TransactionClient,
  teamId: string,
  userId: string,
  roleIds: string[],
  actorId: string,
  replaceExisting: boolean,
): Promise<Array<{ id: string; name: string }>> {
  const uniqueRoleIds = [...new Set(roleIds)].filter(Boolean);

  const roles =
    uniqueRoleIds.length > 0
      ? await tx.role.findMany({
          where: { id: { in: uniqueRoleIds } },
          select: {
            id: true,
            name: true,
            isSystem: true,
            permissions: {
              select: {
                permission: {
                  select: { resource: true, action: true },
                },
              },
            },
          },
        })
      : [];

  if (roles.some((r) => isCanonicalSuperAdminRole(r))) {
    throw new TeamsServiceError(
      403,
      "Forbidden: Super Admin cannot be assigned as a team-scoped role.",
    );
  }

  const byResource = new Map<
    string,
    {
      canView: boolean;
      canCreate: boolean;
      canUpdate: boolean;
      canDelete: boolean;
      exceptionalActions: Set<string>;
    }
  >();

  for (const role of roles) {
    for (const rp of role.permissions) {
      const resource = rp.permission.resource;
      const action = rp.permission.action.toLowerCase();
      let entry = byResource.get(resource);
      if (!entry) {
        entry = {
          canView: false,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          exceptionalActions: new Set<string>(),
        };
        byResource.set(resource, entry);
      }

      if (action === "manage") {
        entry.canView = true;
        entry.canCreate = true;
        entry.canUpdate = true;
        entry.canDelete = true;
      } else if (action === "read" || action === "view") {
        entry.canView = true;
      } else if (action === "create") {
        entry.canCreate = true;
      } else if (action === "update") {
        entry.canUpdate = true;
      } else if (action === "delete") {
        entry.canDelete = true;
      } else {
        entry.exceptionalActions.add(action);
      }
    }
  }

  if (replaceExisting) {
    await tx.teamMemberPermission.deleteMany({
      where: { teamId, userId },
    });
  }

  const rows = [...byResource.entries()].map(([resource, perms]) => ({
    teamId,
    userId,
    resource,
    canView: perms.canView,
    canCreate: perms.canCreate,
    canUpdate: perms.canUpdate,
    canDelete: perms.canDelete,
    exceptionalActions: [...perms.exceptionalActions],
    grantedById: actorId,
  }));

  if (rows.length > 0) {
    await tx.teamMemberPermission.createMany({
      data: rows,
      skipDuplicates: true,
    });
  }

  return roles.map((r) => ({ id: r.id, name: r.name }));
}

export interface AuditLogInput {
  tx?: Prisma.TransactionClient;
  action: string;
  category: string;
  type?: string;
  status?: string;
  details?: unknown;
}

export type AuditLogger = (entry: AuditLogInput) => Promise<void>;

const isSuperAdminUser = (userId: string) =>
  hasSystemRole(userId, ["super admin", "super_admin"]);

export const teamsService = {
  async listMemberRequests(actorId: string, query: { status?: string; teamId?: string }) {
    const { status = "PENDING", teamId } = query;
    const privileged = await isSystemPrivileged(actorId);

    const where: Prisma.TeamMemberRequestWhereInput = {};
    if (status && status.toUpperCase() !== "ALL") {
      where.status = status.toUpperCase() as any;
    }

    if (!privileged) {
      const memberships = await prisma.teamMember.findMany({
        where: { userId: actorId },
        select: { teamId: true, position: true },
      });
      const managedTeamIds = memberships
        .filter((m) => getPositionRank(m.position) >= 2)
        .map((m) => m.teamId);

      if (managedTeamIds.length === 0) {
        throw new TeamsServiceError(
          403,
          "Forbidden: Only Super Admin or Team Leads/Co-Leads can view member requests.",
        );
      }

      if (teamId) {
        if (!managedTeamIds.includes(teamId)) {
          throw new TeamsServiceError(403, "Forbidden: You do not manage this team.");
        }
        where.teamId = teamId;
      } else {
        where.teamId = { in: managedTeamIds };
      }
    } else if (teamId) {
      where.teamId = teamId;
    }

    const requests = await prisma.teamMemberRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        team: { select: { id: true, name: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    });

    const targetIds = Array.from(
      new Set(requests.map((r) => r.targetUserId).filter(Boolean) as string[]),
    );
    const targetUsers = targetIds.length
      ? await prisma.user.findMany({
          where: { id: { in: targetIds } },
          select: { id: true, name: true, email: true },
        })
      : [];
    const targetMap = new Map(targetUsers.map((u) => [u.id, u]));

    return requests.map((r) => ({
      ...r,
      targetUser: r.targetUserId ? targetMap.get(r.targetUserId) || null : null,
    }));
  },

  async approveMemberRequest(requestId: string, actorId: string, log: AuditLogger) {
    const reqRecord = await prisma.teamMemberRequest.findUnique({
      where: { id: requestId },
      include: { team: { select: { id: true, name: true } } },
    });
    if (!reqRecord) {
      throw new TeamsServiceError(404, "Request not found");
    }
    if (reqRecord.status !== "PENDING") {
      throw new TeamsServiceError(
        400,
        `Request is already ${reqRecord.status.toLowerCase()}.`,
      );
    }

    const payload = (reqRecord.payload || {}) as Record<string, any>;

    await prisma.$transaction(async (tx) => {
      if (reqRecord.type === "ADD_NEW") {
        const email = String(payload.email || "").trim().toLowerCase();
        let user = await tx.user.findFirst({
          where: { email: { equals: email, mode: "insensitive" } },
        });
        if (!user) {
          user = await tx.user.create({
            data: {
              id: crypto.randomUUID(),
              name: payload.name || email,
              email,
              emailVerified: true,
              userType: "ADMIN_USER",
              department: payload.department || null,
              post: payload.post || null,
              bio: payload.bio || null,
              linkedin: payload.linkedin || null,
              github: payload.github || null,
              instagram: payload.instagram || null,
              creationSource: "manual",
            },
          });
        }
        await tx.teamMember.upsert({
          where: { teamId_userId: { teamId: reqRecord.teamId, userId: user.id } },
          create: {
            teamId: reqRecord.teamId,
            userId: user.id,
            position: payload.position || "Member",
            positionRole: getPositionRole(payload.position),
          },
          update: {
            position: payload.position || "Member",
            positionRole: getPositionRole(payload.position),
          },
        });
        const roleIds: string[] = Array.isArray(payload.roleIds) ? payload.roleIds : [];
        if (roleIds.length > 0) {
          await syncTeamMemberRolePermissions(
            tx,
            reqRecord.teamId,
            user!.id,
            roleIds,
            actorId,
            false,
          );
        }
      } else if (reqRecord.type === "ADD_EXISTING" && reqRecord.targetUserId) {
        await tx.teamMember.upsert({
          where: { teamId_userId: { teamId: reqRecord.teamId, userId: reqRecord.targetUserId } },
          create: {
            teamId: reqRecord.teamId,
            userId: reqRecord.targetUserId,
            position: payload.position || "Member",
            positionRole: getPositionRole(payload.position),
          },
          update: {
            position: payload.position || "Member",
            positionRole: getPositionRole(payload.position),
          },
        });
      } else if (reqRecord.type === "DELETE_MEMBER" && reqRecord.targetUserId) {
        await tx.teamMember.deleteMany({
          where: { teamId: reqRecord.teamId, userId: reqRecord.targetUserId },
        });
        await tx.permissionDelegation.updateMany({
          where: { teamId: reqRecord.teamId, toUserId: reqRecord.targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.teamMemberRequest.update({
        where: { id: requestId },
        data: {
          status: "APPROVED",
          reviewedById: actorId,
          reviewedAt: new Date(),
        },
      });

      let approvalAction = `Approved ${reqRecord.type.toLowerCase().replace(/_/g, " ")} request for "${reqRecord.team.name}"`;
      let approvalCategory = "Teams";
      if (reqRecord.type === "ADD_NEW") {
        approvalCategory = "Users";
        approvalAction = `Approved & created user "${payload.name || payload.email}" (${payload.email}) in "${reqRecord.team.name}" as ${payload.position || "Member"}`;
      } else if (reqRecord.type === "ADD_EXISTING") {
        approvalAction = `Approved & added member to "${reqRecord.team.name}" as ${payload.position || "Member"}`;
      } else if (reqRecord.type === "DELETE_MEMBER") {
        approvalAction = `Approved & removed member from "${reqRecord.team.name}"`;
      }

      await log({
        tx,
        action: approvalAction,
        category: approvalCategory,
        status: "Approved",
        details: {
          teamId: reqRecord.teamId,
          requestId,
          requestType: reqRecord.type,
          targetUserId: reqRecord.targetUserId,
          payload,
        },
      });
    });
  },

  async rejectMemberRequest(
    requestId: string,
    actorId: string,
    reviewNote: string | undefined,
    log: AuditLogger,
  ) {
    const reqRecord = await prisma.teamMemberRequest.findUnique({
      where: { id: requestId },
      include: { team: { select: { id: true, name: true } } },
    });
    if (!reqRecord) {
      throw new TeamsServiceError(404, "Request not found");
    }
    if (reqRecord.status !== "PENDING") {
      throw new TeamsServiceError(
        400,
        `Request is already ${reqRecord.status.toLowerCase()}.`,
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.teamMemberRequest.update({
        where: { id: requestId },
        data: {
          status: "REJECTED",
          reviewedById: actorId,
          reviewedAt: new Date(),
          reviewNote: reviewNote?.trim() || null,
        },
      });

      await log({
        tx,
        action: `Rejected ${reqRecord.type === "ADD_NEW" ? "new user" : reqRecord.type === "DELETE_MEMBER" ? "member removal" : "member add"} request for "${reqRecord.team.name}"`,
        category: reqRecord.type === "ADD_NEW" ? "Users" : "Teams",
        status: "Rejected",
        details: {
          teamId: reqRecord.teamId,
          requestId,
          requestType: reqRecord.type,
          targetUserId: reqRecord.targetUserId,
          reviewNote: reviewNote?.trim() || null,
        },
      });
    });
  },

  async getOverview(actorId: string) {
    const privileged = await isSystemPrivileged(actorId);

    const [teams, memberships] = await Promise.all([
      prisma.team.findMany({
        select: { id: true, _count: { select: { members: true } } },
      }),
      prisma.teamMember.findMany({
        select: { userId: true, position: true, teamId: true },
      }),
    ]);

    const visibleMemberships = privileged
      ? memberships
      : memberships.filter((m) =>
          memberships.some((own) => own.userId === actorId && own.teamId === m.teamId),
        );

    const totalLeads = visibleMemberships.filter((m) => getPositionRank(m.position) === 3).length;
    const totalCoLeads = visibleMemberships.filter((m) => getPositionRank(m.position) === 2).length;
    const uniqueMembers = new Set(visibleMemberships.map((m) => m.userId)).size;

    return {
      totalTeams: teams.length,
      activeTeams: teams.filter((t) => t._count.members > 0).length,
      totalMembers: uniqueMembers,
      totalLeads,
      totalCoLeads,
    };
  },

  async listTeams(actorId: string) {
    const [privileged, canReadAllTeams] = await Promise.all([
      isSystemPrivileged(actorId),
      hasPermission(actorId, "team", "read"),
    ]);

    const teams = await prisma.team.findMany({
      where:
        privileged || canReadAllTeams
          ? undefined
          : {
              members: {
                some: {
                  userId: actorId,
                },
              },
            },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        order: true,
        createdAt: true,
        updatedAt: true,
        members: {
          orderBy: [{ order: "asc" }, { user: { name: "asc" } }],
          select: {
            userId: true,
            position: true,
            order: true,
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        roles: {
          select: {
            role: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        _count: {
          select: {
            members: true,
            applications: true,
          },
        },
      },
    });

    return teams
      .filter(
        (team) =>
          privileged ||
          canReadAllTeams ||
          team.members.some(
            (m) => m.userId === actorId && getPositionRank(m.position) >= 2,
          ),
      )
      .map((team) => {
        const leadMember = team.members.find((m) => getPositionRank(m.position) === 3);
        const coLeadMember = team.members.find((m) => getPositionRank(m.position) === 2);
        return {
          id: team.id,
          name: team.name,
          description: team.description,
          type: team.type,
          order: team.order,
          createdAt: team.createdAt,
          updatedAt: team.updatedAt,
          memberCount: team._count.members,
          applicationCount: team._count.applications,
          leadName: leadMember?.user?.name || null,
          coLeadName: coLeadMember?.user?.name || null,
          members: team.members.map((m) => ({
            id: m.user.id,
            name: m.user.name,
            position: m.position,
            memberOrder: m.order,
          })),
          roles: team.roles.map((tr) => ({
            id: tr.role.id,
            name: tr.role.name,
          })),
        };
      });
  },

  async getTeamById(id: string, actorId: string) {
    const [privileged, canReadAllTeams] = await Promise.all([
      isSystemPrivileged(actorId),
      hasPermission(actorId, "team", "read"),
    ]);

    if (!privileged && !canReadAllTeams) {
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId: actorId } },
      });
      if (!membership || getPositionRank(membership.position) < 2) {
        throw new TeamsServiceError(
          403,
          "Forbidden: Only team Leads, Co-Leads, or authorized admins can access this team.",
        );
      }
    }

    const team = await prisma.team.findUnique({
      where: { id },
      include: {
        members: {
          orderBy: [{ order: "asc" }, { user: { name: "asc" } }],
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phoneNumber: true,
                image: true,
                department: true,
                post: true,
                bio: true,
                linkedin: true,
                github: true,
                instagram: true,
                banned: true,
                roles: {
                  select: {
                    role: {
                      select: { id: true, name: true },
                    },
                  },
                },
              },
            },
            memberPermissions: true,
          },
        },
        roles: {
          include: {
            role: {
              select: {
                id: true,
                name: true,
                description: true,
                isSystem: true,
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
        permissions: {
          include: {
            permission: true,
          },
        },
        interviewRounds: {
          include: {
            evaluationParameters: true,
          },
        },
      },
    });

    if (!team) {
      throw new TeamsServiceError(404, "Team not found");
    }

    return {
      id: team.id,
      name: team.name,
      description: team.description,
      type: team.type,
      order: team.order,
      createdAt: team.createdAt,
      updatedAt: team.updatedAt,
      members: team.members.map((m) => ({
        ...m.user,
        position: m.position,
        memberOrder: m.order,
        roles: m.user.roles.map((r) => r.role.name),
        roleIds: m.user.roles.map((r) => r.role.id),
        personalRoles: m.user.roles.map((r) => r.role),
        teamRoles: team.roles.map((tr) => tr.role),
        memberPermissions: m.memberPermissions,
      })),
      roles: team.roles.map((tr) => ({
        id: tr.role.id,
        name: tr.role.name,
        description: tr.role.description,
        isSystem: tr.role.isSystem,
        permissions: (tr.role.permissions || []).map((rp) => ({
          id: rp.permission.id,
          resource: rp.permission.resource,
          action: rp.permission.action,
          scope: rp.permission.scope,
        })),
      })),
      permissions: team.permissions.map((tp) => ({
        id: tp.permission.id,
        resource: tp.permission.resource,
        action: tp.permission.action,
        scope: tp.permission.scope,
        key: `${tp.permission.resource}:${tp.permission.action}:${tp.permission.scope.toLowerCase()}`,
      })),
      interviewRounds: team.interviewRounds,
    };
  },

  async getAvailableUsers(teamId: string, actorId: string) {
    const [privileged, canAssignTeams] = await Promise.all([
      isSystemPrivileged(actorId),
      hasPermission(actorId, "team", "assign"),
    ]);

    if (!privileged && !canAssignTeams) {
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId, userId: actorId } },
      });
      if (!membership || getPositionRank(membership.position) < 2) {
        throw new TeamsServiceError(403, "Forbidden");
      }
    }

    const users = await prisma.user.findMany({
      where: { banned: false },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        teamMemberships: {
          select: {
            team: { select: { id: true, name: true } },
          },
        },
      },
    });

    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      team: u.teamMemberships[0]?.team || null,
    }));
  },

  async createTeam(data: CreateTeamInput, actorId: string, log: AuditLogger) {
    const {
      name,
      description,
      type,
      order,
      roleIds,
      permissionKeys,
      memberUserIds,
      members,
    } = data;

    if (roleIds && roleIds.length > 0) {
      const systemRolesInRequest = await prisma.role.findMany({
        where: { id: { in: roleIds }, isSystem: true },
        select: { name: true },
      });
      if (systemRolesInRequest.length > 0) {
        throw new TeamsServiceError(
          403,
          "System-level roles cannot be assigned to teams.",
        );
      }
    }

    const existing = await prisma.team.findUnique({ where: { name } });
    if (existing) {
      throw new TeamsServiceError(409, `A team named "${name}" already exists.`);
    }

    const team = await prisma.team.create({
      data: {
        name,
        description: description || null,
        type,
        order,
      },
    });

    if (roleIds && roleIds.length > 0) {
      const validRoles = await prisma.role.findMany({
        where: { id: { in: roleIds } },
        select: { id: true },
      });
      if (validRoles.length > 0) {
        await prisma.teamRole.createMany({
          data: validRoles.map((r) => ({ teamId: team.id, roleId: r.id })),
          skipDuplicates: true,
        });
      }
    }

    if (permissionKeys && permissionKeys.length > 0) {
      for (const key of permissionKeys) {
        const [resource, action, scope] = key.split(":");
        if (!resource || !action || !scope) continue;

        const normalizedScope = scope.toLowerCase() as "own" | "any";
        const dbPerm = await prisma.permission.findFirst({
          where: {
            resource,
            action,
            scope: normalizedScope,
          },
        });

        if (dbPerm) {
          await prisma.teamPermission.upsert({
            where: {
              teamId_permissionId: {
                teamId: team.id,
                permissionId: dbPerm.id,
              },
            },
            create: {
              teamId: team.id,
              permissionId: dbPerm.id,
            },
            update: {},
          });
        }
      }
    }

    const memberEntries =
      members && members.length > 0
        ? members
        : (memberUserIds || []).map((userId, idx) => ({
            userId,
            position: "Member",
            order: idx,
          }));

    for (const entry of memberEntries) {
      await prisma.teamMember.upsert({
        where: {
          teamId_userId: {
            teamId: team.id,
            userId: entry.userId,
          },
        },
        create: {
          teamId: team.id,
          userId: entry.userId,
          position: entry.position || "Member",
          positionRole: getPositionRole(entry.position),
          order: entry.order ?? 0,
        },
        update: {
          position: entry.position || "Member",
          positionRole: getPositionRole(entry.position),
          order: entry.order ?? 0,
        },
      });
    }

    await log({
      action: `Created new team: "${team.name}" (${team.type})`,
      category: "Teams",
      details: {
        teamId: team.id,
        teamName: team.name,
        teamType: team.type,
        assignedPermissions: permissionKeys || [],
        assignedMemberCount: memberEntries.length,
      },
    });

    return team;
  },

  async updateTeam(id: string, data: UpdateTeamInput, actorId: string, log: AuditLogger) {
    const existing = await prisma.team.findUnique({
      where: { id },
      include: { members: true },
    });
    if (!existing) {
      throw new TeamsServiceError(404, "Team not found");
    }

    const {
      name,
      description,
      type,
      order,
      roleIds,
      permissionKeys,
      memberUserIds,
      members,
      leadUserId,
      coLeadUserIds,
    } = data;

    const [actorPrivileged, canUpdateAnyTeam] = await Promise.all([
      isSystemPrivileged(actorId),
      hasPermission(actorId, "team", "update"),
    ]);

    if (!actorPrivileged && !canUpdateAnyTeam) {
      const actorMembership = existing.members.find((m) => m.userId === actorId);
      if (!actorMembership || getPositionRank(actorMembership.position) < 2) {
        throw new TeamsServiceError(
          403,
          "Forbidden: You do not have permission to update this team.",
        );
      }

      const triesRestrictedField =
        (name !== undefined && name !== existing.name) ||
        type !== undefined ||
        order !== undefined ||
        roleIds !== undefined ||
        permissionKeys !== undefined ||
        memberUserIds !== undefined ||
        members !== undefined ||
        leadUserId !== undefined ||
        coLeadUserIds !== undefined;

      if (triesRestrictedField) {
        throw new TeamsServiceError(
          403,
          "Leads and Co-Leads can only edit the team description. Only Super Admin can modify team name, roles, or access.",
        );
      }
    }

    if (roleIds && roleIds.length > 0) {
      const systemRolesInRequest = await prisma.role.findMany({
        where: { id: { in: roleIds }, isSystem: true },
        select: { name: true },
      });
      if (systemRolesInRequest.length > 0) {
        throw new TeamsServiceError(
          403,
          "System-level roles cannot be assigned to teams.",
        );
      }
    }

    if (name && name !== existing.name) {
      const nameConflict = await prisma.team.findUnique({ where: { name } });
      if (nameConflict) {
        throw new TeamsServiceError(409, `A team named "${name}" already exists.`);
      }
    }

    const existingMemberMap = new Map(
      existing.members.map((m) => [m.userId, { position: m.position, order: m.order }]),
    );

    let finalMemberCount: number | undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const team = await tx.team.update({
        where: { id },
        data: {
          ...(name ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(order !== undefined ? { order } : {}),
        },
      });

      if (roleIds !== undefined) {
        await tx.teamRole.deleteMany({ where: { teamId: id } });
        if (roleIds.length > 0) {
          const validRoles = await tx.role.findMany({
            where: { id: { in: roleIds } },
            select: { id: true },
          });
          if (validRoles.length > 0) {
            await tx.teamRole.createMany({
              data: validRoles.map((r) => ({ teamId: id, roleId: r.id })),
              skipDuplicates: true,
            });
          }
        }
      }

      if (permissionKeys !== undefined) {
        await tx.teamPermission.deleteMany({ where: { teamId: id } });

        for (const key of permissionKeys) {
          const [resource, action, scope] = key.split(":");
          if (!resource || !action || !scope) continue;

          const normalizedScope = scope.toLowerCase() as "own" | "any";
          const dbPerm = await tx.permission.findFirst({
            where: {
              resource,
              action,
              scope: normalizedScope,
            },
          });

          if (dbPerm) {
            await tx.teamPermission.create({
              data: {
                teamId: id,
                permissionId: dbPerm.id,
              },
            });
          }
        }
      }

      const hasMemberChanges =
        members !== undefined ||
        memberUserIds !== undefined ||
        leadUserId !== undefined ||
        coLeadUserIds !== undefined;

      if (hasMemberChanges) {
        const nextMembersMap = new Map<string, { position: string; order: number }>();

        if (members !== undefined) {
          members.forEach((m, idx) => {
            nextMembersMap.set(m.userId, {
              position: m.position || existingMemberMap.get(m.userId)?.position || "Member",
              order: m.order ?? existingMemberMap.get(m.userId)?.order ?? idx,
            });
          });
        } else if (memberUserIds !== undefined) {
          memberUserIds.forEach((userId, idx) => {
            nextMembersMap.set(userId, {
              position: existingMemberMap.get(userId)?.position || "Member",
              order: existingMemberMap.get(userId)?.order ?? idx,
            });
          });
        } else {
          existing.members.forEach((m) => {
            nextMembersMap.set(m.userId, { position: m.position, order: m.order });
          });
        }

        if (leadUserId !== undefined || coLeadUserIds !== undefined) {
          const coLeadSet = new Set((coLeadUserIds || []).filter((uid) => uid !== leadUserId));

          for (const [uid, entry] of nextMembersMap.entries()) {
            const rank = getPositionRank(entry.position);
            if (leadUserId !== undefined && rank === 3 && uid !== leadUserId && !coLeadSet.has(uid)) {
              nextMembersMap.set(uid, { ...entry, position: "Member" });
            } else if (coLeadUserIds !== undefined && rank === 2 && !coLeadSet.has(uid) && uid !== leadUserId) {
              nextMembersMap.set(uid, { ...entry, position: "Member" });
            }
          }

          if (leadUserId) {
            const prev = nextMembersMap.get(leadUserId) ?? existingMemberMap.get(leadUserId);
            const keepExistingLeadTitle = prev && getPositionRank(prev.position) === 3;
            nextMembersMap.set(leadUserId, {
              position: keepExistingLeadTitle ? prev.position : "Lead",
              order: prev?.order ?? 0,
            });
          }

          if (coLeadUserIds !== undefined) {
            for (const coId of coLeadSet) {
              const prev = nextMembersMap.get(coId) ?? existingMemberMap.get(coId);
              const keepExistingCoLeadTitle = prev && getPositionRank(prev.position) === 2;
              nextMembersMap.set(coId, {
                position: keepExistingCoLeadTitle ? prev.position : "Co-Lead",
                order: prev?.order ?? 0,
              });
            }
          }
        }

        const removedUserIds = existing.members
          .map((m) => m.userId)
          .filter((uid) => !nextMembersMap.has(uid));

        if (removedUserIds.length > 0) {
          await tx.teamMember.deleteMany({
            where: { teamId: id, userId: { in: removedUserIds } },
          });
        }

        for (const [userId, entry] of nextMembersMap.entries()) {
          await tx.teamMember.upsert({
            where: { teamId_userId: { teamId: id, userId } },
            create: {
              teamId: id,
              userId,
              position: entry.position,
              positionRole: getPositionRole(entry.position),
              order: entry.order,
            },
            update: {
              position: entry.position,
              positionRole: getPositionRole(entry.position),
              order: entry.order,
            },
          });
        }

        finalMemberCount = nextMembersMap.size;
      }

      return team;
    });

    await log({
      action: `Updated team configuration: "${updated.name}"`,
      category: "Teams",
      details: {
        teamId: id,
        teamName: updated.name,
        updatedPermissions: permissionKeys,
        memberCount: finalMemberCount,
      },
    });

    return updated;
  },

  async updateTeamRoles(id: string, roleIds: string[], actorId: string, log: AuditLogger) {
    const team = await prisma.team.findUnique({ where: { id } });
    if (!team) {
      throw new TeamsServiceError(404, "Team not found");
    }

    if (roleIds.length > 0) {
      const systemRolesInRequest = await prisma.role.findMany({
        where: { id: { in: roleIds }, isSystem: true },
        select: { name: true },
      });
      if (systemRolesInRequest.length > 0) {
        throw new TeamsServiceError(
          403,
          "System-level roles cannot be assigned to teams.",
        );
      }
    }

    const validRoles = await prisma.role.findMany({
      where: { id: { in: roleIds } },
      select: { id: true, name: true, description: true, isSystem: true },
    });

    await prisma.$transaction(async (tx) => {
      await tx.teamRole.deleteMany({ where: { teamId: id } });
      if (validRoles.length > 0) {
        await tx.teamRole.createMany({
          data: validRoles.map((r) => ({ teamId: id, roleId: r.id })),
          skipDuplicates: true,
        });
      }

      await log({
        tx,
        action: `Updated team roles for "${team.name}": ${validRoles.map((r) => r.name).join(", ") || "None"}`,
        category: "Teams",
        details: {
          teamId: id,
          roleIds: validRoles.map((r) => r.id),
          roleNames: validRoles.map((r) => r.name),
        },
      });
    });

    return validRoles;
  },

  async deleteTeam(id: string, log: AuditLogger) {
    const team = await prisma.team.findUnique({
      where: { id },
      include: { _count: { select: { applications: true } } },
    });

    if (!team) {
      throw new TeamsServiceError(404, "Team not found");
    }

    if (team._count.applications > 0) {
      throw new TeamsServiceError(
        400,
        `Cannot delete team "${team.name}" because it has ${team._count.applications} linked induction applications. Reassign or resolve applications first.`,
      );
    }

    await prisma.team.delete({ where: { id } });

    await log({
      action: `Deleted team: "${team.name}"`,
      category: "Teams",
    });

    return team;
  },

  async addMembers(id: string, data: AddMembersInput, actorId: string, log: AuditLogger) {
    const team = await prisma.team.findUnique({ where: { id } });
    if (!team) {
      throw new TeamsServiceError(404, "Team not found");
    }

    for (const userId of data.userIds) {
      const check = await canManageTeamMember(actorId, userId, id);
      if (!check.allowed) {
        throw new TeamsServiceError(403, check.reason || "Forbidden");
      }
    }

    const isSuperAdminActor = await isSuperAdminUser(actorId);
    if (!isSuperAdminActor) {
      const actorMembership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId: actorId } },
      });
      const actorRank = actorMembership ? getPositionRank(actorMembership.position) : 0;
      const requestedRank = getPositionRank(data.position);
      if (requestedRank >= actorRank) {
        throw new TeamsServiceError(
          403,
          "Cannot add a member with a designation equal to or higher than your own.",
        );
      }

      for (const userId of data.userIds) {
        const existingPending = await prisma.teamMemberRequest.findFirst({
          where: { teamId: id, targetUserId: userId, type: "ADD_EXISTING", status: "PENDING" },
        });
        if (!existingPending) {
          await prisma.teamMemberRequest.create({
            data: {
              teamId: id,
              type: "ADD_EXISTING",
              requestedById: actorId,
              targetUserId: userId,
              payload: { position: data.position },
            },
          });
        }
      }
      await log({
        action: `Requested to add ${data.userIds.length} member(s) to "${team.name}" as ${data.position}`,
        category: "Teams",
        status: "Pending",
        details: {
          teamId: id,
          userIds: data.userIds,
          position: data.position,
          requestType: "ADD_EXISTING",
        },
      });
      return {
        pendingApproval: true as const,
        message: "Request sent to Super Admin for approval.",
      };
    }

    await prisma.$transaction(async (tx) => {
      for (const userId of data.userIds) {
        await tx.teamMember.upsert({
          where: {
            teamId_userId: {
              teamId: id,
              userId,
            },
          },
          create: {
            teamId: id,
            userId,
            position: data.position,
            positionRole: getPositionRole(data.position),
          },
          update: {
            position: data.position,
            positionRole: getPositionRole(data.position),
          },
        });
      }

      await log({
        tx,
        action: `Added ${data.userIds.length} member(s) to "${team.name}" as ${data.position}`,
        category: "Teams",
        details: {
          teamId: id,
          userIds: data.userIds,
          position: data.position,
        },
      });
    });

    return {
      pendingApproval: false as const,
      message: "Members assigned to team.",
    };
  },

  async createAndAddMember(
    id: string,
    data: CreateAndAddMemberInput,
    actorId: string,
    log: AuditLogger,
  ) {
    const team = await prisma.team.findUnique({ where: { id } });
    if (!team) {
      throw new TeamsServiceError(404, "Team not found");
    }

    const [actorPrivileged, actorAuth] = await Promise.all([
      isSystemPrivileged(actorId),
      permissionService.getAuthorizationContext(actorId),
    ]);

    if (!actorPrivileged && !actorAuth.isSuperAdmin) {
      const hasTeamAssign = actorAuth.permissions.some(
        (p) =>
          p.key === "team:assign:any" ||
          p.key === "team:update:any" ||
          p.key === "user:create:any",
      );
      if (!hasTeamAssign) {
        const actorMembership = await prisma.teamMember.findUnique({
          where: { teamId_userId: { teamId: id, userId: actorId } },
        });
        if (!actorMembership || getPositionRank(actorMembership.position) < 2) {
          throw new TeamsServiceError(
            403,
            "Forbidden: Only Super Admin or Team Leads/Co-Leads can create and add members.",
          );
        }
      }

      const actorMembership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId: actorId } },
      });
      const actorRank = actorMembership ? getPositionRank(actorMembership.position) : 0;
      const requestedRank = getPositionRank(data.position);
      if (actorMembership && requestedRank >= actorRank) {
        throw new TeamsServiceError(
          403,
          "Cannot assign a designation equal to or higher than your own.",
        );
      }

      if (data.roleIds.length > 0) {
        const teamRoles = await prisma.teamRole.findMany({
          where: { teamId: id },
          select: { roleId: true },
        });
        const teamRoleIds = new Set(teamRoles.map((tr) => tr.roleId));
        const unauthorizedRole = data.roleIds.find((rId) => !teamRoleIds.has(rId));
        if (unauthorizedRole) {
          throw new TeamsServiceError(
            403,
            "Leads and Co-Leads can only assign roles that this team currently holds. Personal accesses cannot be shared.",
          );
        }
      }
    }

    if (data.roleIds.length > 0 && !actorAuth.isSuperAdmin) {
      const superAdminRole = await prisma.role.findUnique({
        where: { name: "Super Admin" },
      });
      if (superAdminRole && data.roleIds.includes(superAdminRole.id)) {
        throw new TeamsServiceError(403, "Only Super Admins can assign the Super Admin role.");
      }
    }

    if (!(await isSuperAdminUser(actorId))) {
      if (!isAllowedGoogleEmail(data.email)) {
        throw new TeamsServiceError(
          400,
          "Invalid email address. Please provide a valid Google email.",
        );
      }
      const existingUser = await prisma.user.findFirst({
        where: { email: { equals: data.email, mode: "insensitive" } },
        select: { id: true },
      });
      if (existingUser) {
        throw new TeamsServiceError(
          409,
          "A user with this email already exists. Please use Add Existing User instead.",
        );
      }
      const existingPending = await prisma.teamMemberRequest.findFirst({
        where: {
          teamId: id,
          type: "ADD_NEW",
          status: "PENDING",
          payload: { path: ["email"], equals: data.email },
        },
      });
      if (existingPending) {
        throw new TeamsServiceError(
          409,
          "A pending approval request for this email already exists.",
        );
      }
      const createdRequest = await prisma.teamMemberRequest.create({
        data: {
          teamId: id,
          type: "ADD_NEW",
          requestedById: actorId,
          payload: data as any,
        },
      });
      await log({
        action: `Requested new user "${data.name}" (${data.email}) for "${team.name}" as ${data.position}`,
        category: "Users",
        status: "Pending",
        details: {
          teamId: id,
          requestId: createdRequest.id,
          email: data.email,
          name: data.name,
          position: data.position,
          department: data.department || null,
          requestType: "ADD_NEW",
        },
      });
      return {
        pendingApproval: true as const,
        request: createdRequest,
        message: `Request to add ${data.name} sent to Super Admin for approval.`,
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      let user = await tx.user.findFirst({
        where: { email: { equals: data.email, mode: "insensitive" } },
      });

      let createdNewUser = false;
      if (!user) {
        createdNewUser = true;
        user = await tx.user.create({
          data: {
            id: crypto.randomUUID(),
            name: data.name,
            email: data.email,
            emailVerified: true,
            userType: "ADMIN_USER",
            phoneNumber: data.phoneNumber || null,
            department: data.department || null,
            post: data.post || null,
            bio: data.bio || null,
            linkedin: data.linkedin || null,
            github: data.github || null,
            instagram: data.instagram || null,
            creationSource: "manual",
          },
        });
      } else {
        user = await tx.user.update({
          where: { id: user.id },
          data: {
            ...(data.name ? { name: data.name } : {}),
            ...(data.phoneNumber !== undefined ? { phoneNumber: data.phoneNumber || null } : {}),
            ...(data.department !== undefined ? { department: data.department || null } : {}),
            ...(data.post !== undefined ? { post: data.post || null } : {}),
            ...(data.bio !== undefined ? { bio: data.bio || null } : {}),
            ...(data.linkedin !== undefined ? { linkedin: data.linkedin || null } : {}),
            ...(data.github !== undefined ? { github: data.github || null } : {}),
            ...(data.instagram !== undefined ? { instagram: data.instagram || null } : {}),
          },
        });
      }

      await tx.teamMember.upsert({
        where: { teamId_userId: { teamId: id, userId: user.id } },
        create: {
          teamId: id,
          userId: user.id,
          position: data.position,
          positionRole: getPositionRole(data.position),
        },
        update: {
          position: data.position,
          positionRole: getPositionRole(data.position),
        },
      });

      if (data.roleIds.length > 0) {
        await syncTeamMemberRolePermissions(
          tx,
          id,
          user.id,
          data.roleIds,
          actorId,
          false,
        );
      }

      await log({
        tx,
        action: `${createdNewUser ? "Created user" : "Updated & added user"} "${user.name || user.email}" (${user.email}) in "${team.name}" as ${data.position}`,
        category: "Users",
        details: {
          teamId: id,
          targetUserId: user.id,
          email: user.email,
          position: data.position,
          roleIds: data.roleIds,
        },
      });

      return { user, createdNewUser };
    });

    return {
      pendingApproval: false as const,
      user: result.user,
      createdNewUser: result.createdNewUser,
      message: `${result.user.name || result.user.email} added to ${team.name}.`,
    };
  },

  async updateMemberRoles(id: string, userId: string, roleIds: string[], actorId: string) {
    const check = await canManageTeamMember(actorId, userId, id);
    if (!check.allowed) {
      throw new TeamsServiceError(403, check.reason || "Forbidden");
    }

    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: id, userId } },
      select: { teamId: true, userId: true },
    });
    if (!membership) {
      throw new TeamsServiceError(404, "Team member not found.");
    }

    const actorAuth = await permissionService.getAuthorizationContext(actorId);
    if (!actorAuth.isSuperAdmin) {
      const teamRoles = await prisma.teamRole.findMany({
        where: { teamId: id },
        select: { roleId: true },
      });
      const teamRoleIds = new Set(teamRoles.map((tr) => tr.roleId));
      for (const rId of new Set(roleIds)) {
        if (!teamRoleIds.has(rId)) {
          throw new TeamsServiceError(
            403,
            "Leads and Co-Leads can only assign roles that this team currently holds.",
          );
        }
      }
    }

    return prisma.$transaction(async (tx) =>
      syncTeamMemberRolePermissions(tx, id, userId, roleIds, actorId, true),
    );
  },

  async updateMemberPosition(
    id: string,
    userId: string,
    data: UpdateMemberPositionInput,
    actorId: string,
    log: AuditLogger,
  ) {
    const check = await canManageTeamMember(actorId, userId, id);
    if (!check.allowed) {
      throw new TeamsServiceError(403, check.reason || "Forbidden");
    }

    if (!(await isSystemPrivileged(actorId))) {
      const actorMembership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId: actorId } },
      });
      const actorRank = actorMembership ? getPositionRank(actorMembership.position) : 0;
      const requestedRank = getPositionRank(data.position);
      const exceedsAllowed =
        actorRank >= 3 ? requestedRank > actorRank : requestedRank >= actorRank;
      if (exceedsAllowed) {
        throw new TeamsServiceError(
          403,
          actorRank >= 3
            ? "Cannot assign a designation higher than Lead."
            : "Co-Leads can only assign Member or lower positions.",
        );
      }
    }

    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: id, userId } },
    });

    if (!membership) {
      throw new TeamsServiceError(404, "Team membership not found");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.teamMember.update({
        where: { teamId_userId: { teamId: id, userId } },
        data: {
          position: data.position,
          positionRole: getPositionRole(data.position),
          ...(data.order !== undefined ? { order: data.order } : {}),
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          team: { select: { id: true, name: true } },
        },
      });

      await log({
        tx,
        action: `Changed ${res.user.name || res.user.email}'s position in "${res.team.name}" from ${membership.position} to ${res.position}`,
        category: "Teams",
        details: {
          teamId: id,
          targetUserId: userId,
          previousState: { position: membership.position },
          newState: { position: res.position },
        },
      });

      return res;
    });

    return {
      ...updated.user,
      position: updated.position,
      order: updated.order,
      teamName: updated.team.name,
    };
  },

  async removeMember(id: string, userId: string, actorId: string, log: AuditLogger) {
    const check = await canManageTeamMember(actorId, userId, id);
    if (!check.allowed) {
      throw new TeamsServiceError(403, check.reason || "Forbidden");
    }

    const existing = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: id, userId } },
      include: {
        user: { select: { name: true, email: true } },
        team: { select: { name: true } },
      },
    });

    if (!(await isSuperAdminUser(actorId))) {
      const existingPending = await prisma.teamMemberRequest.findFirst({
        where: { teamId: id, targetUserId: userId, type: "DELETE_MEMBER", status: "PENDING" },
      });
      if (existingPending) {
        throw new TeamsServiceError(
          409,
          "A pending removal request for this member already exists.",
        );
      }
      const createdRequest = await prisma.teamMemberRequest.create({
        data: {
          teamId: id,
          type: "DELETE_MEMBER",
          requestedById: actorId,
          targetUserId: userId,
          payload: {
            position: existing?.position || "Member",
            userName: existing?.user?.name || null,
            userEmail: existing?.user?.email || null,
          },
        },
      });
      await log({
        action: `Requested to remove "${existing?.user?.name || existing?.user?.email || userId}" from team`,
        category: "Teams",
        status: "Pending",
        details: {
          teamId: id,
          requestId: createdRequest.id,
          targetUserId: userId,
          requestType: "DELETE_MEMBER",
        },
      });
      return {
        pendingApproval: true as const,
        request: createdRequest,
        message: `Removal request for ${existing?.user?.name || existing?.user?.email || "member"} sent to Super Admin for approval.`,
      };
    }

    await prisma.$transaction(async (tx) => {
      await tx.teamMember.deleteMany({
        where: {
          teamId: id,
          userId,
        },
      });

      await tx.permissionDelegation.updateMany({
        where: { teamId: id, toUserId: userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await log({
        tx,
        action: `Removed ${existing?.user?.name || existing?.user?.email || userId} from "${existing?.team?.name || id}"`,
        category: "Teams",
        details: {
          teamId: id,
          targetUserId: userId,
          previousState: { position: existing?.position },
        },
      });
    });

    return {
      pendingApproval: false as const,
      message: "Member removed from team.",
    };
  },

  async getTeamActivity(id: string, actorId: string) {
    const privileged = await isSystemPrivileged(actorId);
    if (!privileged) {
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId: actorId } },
      });
      if (!membership) {
        throw new TeamsServiceError(403, "Forbidden: Not a member of this team.");
      }
    }

    const { scope, teamFilters } = await getVisibleActivityLogScope(actorId, id);
    const teamFilter = teamFilters.find((f) => f.teamId === id);

    return prisma.systemActivityLog.findMany({
      where: {
        teamId: id,
        ...(scope !== "all"
          ? { userId: { in: teamFilter ? teamFilter.userIds : [actorId] } }
          : {}),
      },
      orderBy: { timestamp: "desc" },
      take: 50,
      select: {
        id: true,
        userId: true,
        teamId: true,
        userName: true,
        userRole: true,
        resource: true,
        action: true,
        targetEntity: true,
        targetId: true,
        category: true,
        type: true,
        status: true,
        timestamp: true,
      },
    });
  },
};

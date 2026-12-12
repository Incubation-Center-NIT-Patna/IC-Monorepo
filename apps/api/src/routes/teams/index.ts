import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { prisma } from "@repo/database";
import { TeamPermissions } from "@repo/rbac";
import { isAllowedGoogleEmail } from "@repo/auth/server";
import { requireAuth } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/adminAuth";
import { authorize } from "../../middleware/rbac";
import {
  canManageTeamMember,
  getPositionRank,
  getVisibleActivityLogScope,
  hasPermission,
  hasSystemRole,
  isSystemPrivileged,
} from "../../middleware/team-rbac";
import { permissionService } from "../../rbac";
import { memberPermissionsRoutes } from "./member-permissions";

const teamMemberInputSchema = z.object({
  userId: z.string().min(1),
  position: z.string().min(1).max(80).trim().default("Member"),
  order: z.coerce.number().int().default(0),
});

const createTeamSchema = z.object({
  name: z.string().min(2, "Team name must be at least 2 characters").max(100).trim(),
  description: z.string().max(500).optional(),
  type: z.enum(["OPERATIONAL", "GLOBAL", "FACULTY"]).default("OPERATIONAL"),
  order: z.coerce.number().int().default(0),
  roleIds: z.array(z.string()).optional(),
  permissionKeys: z.array(z.string()).optional(),
  memberUserIds: z.array(z.string()).optional(),
  members: z.array(teamMemberInputSchema).optional(),
});

const updateTeamSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  description: z.string().max(500).optional().nullable(),
  type: z.enum(["OPERATIONAL", "GLOBAL", "FACULTY"]).optional(),
  order: z.coerce.number().int().optional(),
  roleIds: z.array(z.string()).optional(),
  permissionKeys: z.array(z.string()).optional(),
  memberUserIds: z.array(z.string()).optional(),
  members: z.array(teamMemberInputSchema).optional(),
});

const updateTeamRolesSchema = z.object({
  roleIds: z.array(z.string()),
});

const addMembersSchema = z.object({
  userIds: z.array(z.string()).min(1, "At least one user ID is required"),
  position: z.string().min(1).max(80).trim().default("Member"),
});

const createAndAddMemberSchema = z.object({
  name: z.string().min(1, "Name is required").max(120).trim(),
  email: z.string().email("Valid email is required").trim().toLowerCase(),
  phoneNumber: z.string().max(30).optional().nullable(),
  department: z.string().max(150).trim().optional().nullable(),
  post: z.string().max(150).trim().optional().nullable(),
  bio: z.string().max(2000).trim().optional().nullable(),
  linkedin: z.string().max(300).trim().optional().nullable(),
  github: z.string().max(300).trim().optional().nullable(),
  instagram: z.string().max(300).trim().optional().nullable(),
  position: z.string().min(1).max(80).trim().default("Member"),
  roleIds: z.array(z.string()).optional().default([]),
});

const updateMemberRolesSchema = z.object({
  roleIds: z.array(z.string()),
});

const updateMemberPositionSchema = z.object({
  position: z.string().min(1, "Position is required").max(80).trim(),
  order: z.coerce.number().int().optional(),
});

export const teamsRoutes: FastifyPluginAsync = async (app) => {
  const isSuperAdminUser = (userId: string) =>
    hasSystemRole(userId, ["super admin", "super_admin"]);

  async function syncTeamRolesToLeadership(teamId: string, roleIds?: string[]) {
    const effectiveRoleIds =
      roleIds !== undefined
        ? roleIds
        : (
            await prisma.teamRole.findMany({
              where: { teamId },
              select: { roleId: true },
            })
          ).map((tr) => tr.roleId);

    if (effectiveRoleIds.length === 0) return;

    const teamMembers = await prisma.teamMember.findMany({
      where: { teamId },
      select: { userId: true, position: true },
    });
    const leaderUserIds = teamMembers
      .filter((m) => getPositionRank(m.position) >= 2)
      .map((m) => m.userId);

    if (leaderUserIds.length === 0) return;

    await prisma.userRole.createMany({
      data: leaderUserIds.flatMap((userId) =>
        effectiveRoleIds.map((roleId) => ({ userId, roleId })),
      ),
      skipDuplicates: true,
    });
  }

  app.addHook("preHandler", requireAuth);

  // Nested routes for per-member CRUD permissions
  app.register(memberPermissionsRoutes, { prefix: "/:teamId/member-permissions" });

  // 0a. GET /api/teams/member-requests - Pending/reviewed member add/delete requests
  app.get("/member-requests", async (request, reply) => {
    const actor = (request as any).user;
    const { status = "PENDING", teamId } = (request.query || {}) as {
      status?: string;
      teamId?: string;
    };

    const privileged = await isSystemPrivileged(actor.id);
    const where: any = {};
    if (status && status.toUpperCase() !== "ALL") {
      where.status = status.toUpperCase();
    }

    if (!privileged) {
      const memberships = await prisma.teamMember.findMany({
        where: { userId: actor.id },
        select: { teamId: true, position: true },
      });
      const managedTeamIds = memberships
        .filter((m) => getPositionRank(m.position) >= 2)
        .map((m) => m.teamId);

      if (managedTeamIds.length === 0) {
        return reply.status(403).send({
          error: "Forbidden: Only Super Admin or Team Leads/Co-Leads can view member requests.",
        });
      }

      if (teamId) {
        if (!managedTeamIds.includes(teamId)) {
          return reply.status(403).send({ error: "Forbidden: You do not manage this team." });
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

    return reply.send({
      requests: requests.map((r) => ({
        ...r,
        targetUser: r.targetUserId ? targetMap.get(r.targetUserId) || null : null,
      })),
    });
  });

  // 0b. POST /api/teams/member-requests/:requestId/approve (Super Admin only)
  app.post(
    "/member-requests/:requestId/approve",
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const { requestId } = request.params as { requestId: string };
      const actor = (request as any).user;

      const reqRecord = await prisma.teamMemberRequest.findUnique({
        where: { id: requestId },
        include: { team: { select: { id: true, name: true } } },
      });
      if (!reqRecord) {
        return reply.status(404).send({ error: "Request not found" });
      }
      if (reqRecord.status !== "PENDING") {
        return reply.status(400).send({ error: `Request is already ${reqRecord.status.toLowerCase()}.` });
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
          await tx.teamMember.deleteMany({
            where: { userId: user.id, teamId: { not: reqRecord.teamId } },
          });
          await tx.teamMember.upsert({
            where: { teamId_userId: { teamId: reqRecord.teamId, userId: user.id } },
            create: {
              teamId: reqRecord.teamId,
              userId: user.id,
              position: payload.position || "Member",
            },
            update: {
              position: payload.position || "Member",
            },
          });
          const roleIds: string[] = Array.isArray(payload.roleIds) ? payload.roleIds : [];
          if (roleIds.length > 0) {
            const validRoles = await tx.role.findMany({
              where: { id: { in: roleIds }, name: { not: "Super Admin" } },
              select: { id: true },
            });
            if (validRoles.length > 0) {
              await tx.userRole.createMany({
                data: validRoles.map((r) => ({ userId: user!.id, roleId: r.id })),
                skipDuplicates: true,
              });
            }
          }
        } else if (reqRecord.type === "ADD_EXISTING" && reqRecord.targetUserId) {
          await tx.teamMember.deleteMany({
            where: { userId: reqRecord.targetUserId, teamId: { not: reqRecord.teamId } },
          });
          await tx.teamMember.upsert({
            where: { teamId_userId: { teamId: reqRecord.teamId, userId: reqRecord.targetUserId } },
            create: {
              teamId: reqRecord.teamId,
              userId: reqRecord.targetUserId,
              position: payload.position || "Member",
            },
            update: {
              position: payload.position || "Member",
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
            reviewedById: actor.id,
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

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Super Admin",
            userRole: "Super Admin",
            action: approvalAction,
            category: approvalCategory,
            type: "user-action",
            status: "Approved",
            details: {
              teamId: reqRecord.teamId,
              requestId,
              requestType: reqRecord.type,
              targetUserId: reqRecord.targetUserId,
              payload: payload as any,
            },
          },
        });
      });

      (request as any).activityLogged = true;
      return reply.send({ success: true, message: "Request approved." });
    },
  );

  // 0c. POST /api/teams/member-requests/:requestId/reject (Super Admin only)
  app.post(
    "/member-requests/:requestId/reject",
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const { requestId } = request.params as { requestId: string };
      const actor = (request as any).user;
      const body = (request.body || {}) as { reviewNote?: string };

      const reqRecord = await prisma.teamMemberRequest.findUnique({
        where: { id: requestId },
        include: { team: { select: { id: true, name: true } } },
      });
      if (!reqRecord) {
        return reply.status(404).send({ error: "Request not found" });
      }
      if (reqRecord.status !== "PENDING") {
        return reply.status(400).send({ error: `Request is already ${reqRecord.status.toLowerCase()}.` });
      }

      await prisma.$transaction(async (tx) => {
        await tx.teamMemberRequest.update({
          where: { id: requestId },
          data: {
            status: "REJECTED",
            reviewedById: actor.id,
            reviewedAt: new Date(),
            reviewNote: body.reviewNote?.trim() || null,
          },
        });

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Super Admin",
            userRole: "Super Admin",
            action: `Rejected ${reqRecord.type === "ADD_NEW" ? "new user" : reqRecord.type === "DELETE_MEMBER" ? "member removal" : "member add"} request for "${reqRecord.team.name}"`,
            category: reqRecord.type === "ADD_NEW" ? "Users" : "Teams",
            type: "user-action",
            status: "Rejected",
            details: {
              teamId: reqRecord.teamId,
              requestId,
              requestType: reqRecord.type,
              targetUserId: reqRecord.targetUserId,
              reviewNote: body.reviewNote?.trim() || null,
            },
          },
        });
      });

      (request as any).activityLogged = true;
      return reply.send({ success: true, message: "Request rejected." });
    },
  );

  // 0. GET /api/teams/overview - Organization-wide team overview stats
  app.get("/overview", async (request, reply) => {
    const actor = (request as any).user;
    const privileged = await isSystemPrivileged(actor.id);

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
          memberships.some((own) => own.userId === actor.id && own.teamId === m.teamId),
        );

    const totalLeads = visibleMemberships.filter((m) => getPositionRank(m.position) === 3).length;
    const totalCoLeads = visibleMemberships.filter((m) => getPositionRank(m.position) === 2).length;
    const uniqueMembers = new Set(visibleMemberships.map((m) => m.userId)).size;

    return reply.send({
      totalTeams: teams.length,
      activeTeams: teams.filter((t) => t._count.members > 0).length,
      totalMembers: uniqueMembers,
      totalLeads,
      totalCoLeads,
    });
  });

  // 1. GET /api/teams - List teams (all for privileged/team:read:any, own team for Leads/Co-Leads)
  app.get(
    "/",
    async (request, reply) => {
      const actor = (request as any).user;
      const [privileged, canReadAllTeams] = await Promise.all([
        isSystemPrivileged(actor.id),
        hasPermission(actor.id, "team", "read"),
      ]);

      const teams = await prisma.team.findMany({
        where:
          privileged || canReadAllTeams
            ? undefined
            : {
                members: {
                  some: {
                    userId: actor.id,
                  },
                },
              },
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        include: {
          members: {
            orderBy: [{ order: "asc" }, { user: { name: "asc" } }],
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  image: true,
                  department: true,
                  post: true,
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
          _count: {
            select: {
              members: true,
              applications: true,
            },
          },
        },
      });

      const formatted = teams
        .filter(
          (team) =>
            privileged ||
            canReadAllTeams ||
            team.members.some(
              (m) => m.userId === actor.id && getPositionRank(m.position) >= 2,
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
          };
        });

      return reply.send({ teams: formatted });
    },
  );

  // 2. GET /api/teams/:id - Single team details (own team for Leads/Co-Leads, any for privileged/team:read:any)
  app.get(
    "/:id",
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;
      const [privileged, canReadAllTeams] = await Promise.all([
        isSystemPrivileged(actor.id),
        hasPermission(actor.id, "team", "read"),
      ]);

      if (!privileged && !canReadAllTeams) {
        const membership = await prisma.teamMember.findUnique({
          where: { teamId_userId: { teamId: id, userId: actor.id } },
        });
        if (!membership || getPositionRank(membership.position) < 2) {
          return reply.status(403).send({
            error: "Forbidden: Only team Leads, Co-Leads, or authorized admins can access this team.",
          });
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
        return reply.status(404).send({ error: "Team not found" });
      }

      return reply.send({
        team: {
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
        },
      });
    },
  );

  // 2b. GET /api/teams/:id/available-users - Minimal user list for Leads/Co-Leads adding members
  app.get(
    "/:id/available-users",
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;
      const [privileged, canAssignTeams] = await Promise.all([
        isSystemPrivileged(actor.id),
        hasPermission(actor.id, "team", "assign"),
      ]);

      if (!privileged && !canAssignTeams) {
        const membership = await prisma.teamMember.findUnique({
          where: { teamId_userId: { teamId: id, userId: actor.id } },
        });
        if (!membership || getPositionRank(membership.position) < 2) {
          return reply.status(403).send({ error: "Forbidden" });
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

      return reply.send({
        users: users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          team: u.teamMemberships[0]?.team || null,
        })),
      });
    },
  );

  // 3. POST /api/teams - Create a new team (Super Admin only)
  app.post(
    "/",
    {
      preHandler: [requireAdmin],
    },
    async (request, reply) => {
      const parsed = createTeamSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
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
      } = parsed.data;
      const actor = (request as any).user;

      if (roleIds && roleIds.length > 0) {
        const actorAuth = await permissionService.getAuthorizationContext(actor.id);
        if (!actorAuth.isSuperAdmin) {
          const superAdminRole = await prisma.role.findUnique({
            where: { name: "Super Admin" },
          });
          if (superAdminRole && roleIds.includes(superAdminRole.id)) {
            return reply.status(403).send({
              error: "Only Super Admins can assign the Super Admin role to a team.",
            });
          }
        }
      }

      const existing = await prisma.team.findUnique({ where: { name } });
      if (existing) {
        return reply.status(409).send({ error: `A team named "${name}" already exists.` });
      }

      const team = await prisma.team.create({
        data: {
          name,
          description: description || null,
          type,
          order,
        },
      });

      // Assign Team Roles (shared by all team members)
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

      // Assign Permissions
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

      // Assign Members (structured members take precedence over legacy memberUserIds)
      const memberEntries =
        members && members.length > 0
          ? members
          : (memberUserIds || []).map((userId, idx) => ({
              userId,
              position: "Member",
              order: idx,
            }));

      for (const entry of memberEntries) {
        await prisma.teamMember.deleteMany({
          where: { userId: entry.userId, teamId: { not: team.id } },
        });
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
            order: entry.order ?? 0,
          },
          update: {
            position: entry.position || "Member",
            order: entry.order ?? 0,
          },
        });
      }

      await syncTeamRolesToLeadership(team.id);

      await prisma.systemActivityLog.create({
        data: {
          userId: actor.id,
          userName: actor.name || actor.email || "Administrator",
          userRole: actor.role || "Admin",
          action: `Created new team: "${team.name}" (${team.type})`,
          category: "Teams",
          type: "user-action",
          status: "Completed",
          details: {
            teamId: team.id,
            teamName: team.name,
            teamType: team.type,
            assignedPermissions: permissionKeys || [],
            assignedMemberCount: memberEntries.length,
          },
        },
      });

      (request as any).activityLogged = true;
      return reply.status(201).send({ success: true, team });
    },
  );

  // 4. PUT /api/teams/:id - Update team details, permissions, and members + positions
  app.put(
    "/:id",
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateTeamSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const existing = await prisma.team.findUnique({
        where: { id },
        include: { members: true },
      });
      if (!existing) {
        return reply.status(404).send({ error: "Team not found" });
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
      } = parsed.data;
      const actor = (request as any).user;
      const [actorPrivileged, canUpdateAnyTeam] = await Promise.all([
        isSystemPrivileged(actor.id),
        hasPermission(actor.id, "team", "update"),
      ]);

      if (!actorPrivileged && !canUpdateAnyTeam) {
        const actorMembership = existing.members.find((m) => m.userId === actor.id);
        if (!actorMembership || getPositionRank(actorMembership.position) < 2) {
          return reply.status(403).send({
            error: "Forbidden: You do not have permission to update this team.",
          });
        }

        const triesRestrictedField =
          (name !== undefined && name !== existing.name) ||
          type !== undefined ||
          order !== undefined ||
          roleIds !== undefined ||
          permissionKeys !== undefined ||
          memberUserIds !== undefined ||
          members !== undefined;

        if (triesRestrictedField) {
          return reply.status(403).send({
            error:
              "Leads and Co-Leads can only edit the team description. Only Super Admin can modify team name, roles, or access.",
          });
        }
      }

      if (roleIds && roleIds.length > 0) {
        const actorAuth = await permissionService.getAuthorizationContext(actor.id);
        if (!actorAuth.isSuperAdmin) {
          const superAdminRole = await prisma.role.findUnique({
            where: { name: "Super Admin" },
          });
          if (superAdminRole && roleIds.includes(superAdminRole.id)) {
            return reply.status(403).send({
              error: "Only Super Admins can assign the Super Admin role to a team.",
            });
          }
        }
      }

      if (name && name !== existing.name) {
        const nameConflict = await prisma.team.findUnique({ where: { name } });
        if (nameConflict) {
          return reply.status(409).send({ error: `A team named "${name}" already exists.` });
        }
      }

      const updated = await prisma.team.update({
        where: { id },
        data: {
          ...(name ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(order !== undefined ? { order } : {}),
        },
      });

      // Update Team Roles if provided
      if (roleIds !== undefined) {
        await prisma.teamRole.deleteMany({ where: { teamId: id } });
        if (roleIds.length > 0) {
          const validRoles = await prisma.role.findMany({
            where: { id: { in: roleIds } },
            select: { id: true },
          });
          if (validRoles.length > 0) {
            await prisma.teamRole.createMany({
              data: validRoles.map((r) => ({ teamId: id, roleId: r.id })),
              skipDuplicates: true,
            });
          }
        }
      }

      // Update Permissions if provided
      if (permissionKeys !== undefined) {
        await prisma.teamPermission.deleteMany({ where: { teamId: id } });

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
            await prisma.teamPermission.create({
              data: {
                teamId: id,
                permissionId: dbPerm.id,
              },
            });
          }
        }
      }

      // Update Members if provided
      if (members !== undefined || memberUserIds !== undefined) {
        const existingPositionMap = new Map(
          existing.members.map((m) => [m.userId, { position: m.position, order: m.order }]),
        );

        const nextMembers =
          members !== undefined
            ? members
            : (memberUserIds || []).map((userId, idx) => ({
                userId,
                position: existingPositionMap.get(userId)?.position || "Member",
                order: existingPositionMap.get(userId)?.order ?? idx,
              }));

        await prisma.teamMember.deleteMany({ where: { teamId: id } });

        for (const entry of nextMembers) {
          await prisma.teamMember.deleteMany({
            where: { userId: entry.userId, teamId: { not: id } },
          });
          await prisma.teamMember.create({
            data: {
              teamId: id,
              userId: entry.userId,
              position: entry.position || "Member",
              order: entry.order ?? 0,
            },
          });
        }
      }

      await syncTeamRolesToLeadership(id);

      await prisma.systemActivityLog.create({
        data: {
          userId: actor.id,
          userName: actor.name || actor.email || "Administrator",
          userRole: actor.role || "Admin",
          action: `Updated team configuration: "${updated.name}"`,
          category: "Teams",
          type: "user-action",
          status: "Completed",
          details: {
            teamId: id,
            teamName: updated.name,
            updatedPermissions: permissionKeys,
            memberCount: members?.length ?? memberUserIds?.length,
          },
        },
      });

      return reply.send({ success: true, team: updated });
    },
  );

  // 4b. PUT /api/teams/:id/roles - Assign/replace roles for the whole team
  app.put(
    "/:id/roles",
    {
      preHandler: [authorize({ permission: TeamPermissions.UPDATE_ANY })],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;
      const parsed = updateTeamRolesSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const team = await prisma.team.findUnique({ where: { id } });
      if (!team) {
        return reply.status(404).send({ error: "Team not found" });
      }

      const actorAuth = await permissionService.getAuthorizationContext(actor.id);
      if (!actorAuth.isSuperAdmin) {
        const superAdminRole = await prisma.role.findUnique({
          where: { name: "Super Admin" },
        });
        if (superAdminRole) {
          const currentlyHasSuperAdmin = await prisma.teamRole.findUnique({
            where: { teamId_roleId: { teamId: id, roleId: superAdminRole.id } },
          });
          const wantsSuperAdmin = parsed.data.roleIds.includes(superAdminRole.id);
          if (Boolean(currentlyHasSuperAdmin) !== wantsSuperAdmin) {
            return reply.status(403).send({
              error: "Only Super Admins can assign or remove the Super Admin role on a team.",
            });
          }
        }
      }

      const validRoles = await prisma.role.findMany({
        where: { id: { in: parsed.data.roleIds } },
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

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Administrator",
            userRole: actor.role || "Admin",
            action: `Updated team roles for "${team.name}": ${validRoles.map((r) => r.name).join(", ") || "None"}`,
            category: "Teams",
            type: "user-action",
            status: "Completed",
            details: {
              teamId: id,
              roleIds: validRoles.map((r) => r.id),
              roleNames: validRoles.map((r) => r.name),
            },
          },
        });
      });

      await syncTeamRolesToLeadership(
        id,
        validRoles.map((r) => r.id),
      );

      (request as any).activityLogged = true;
      return reply.send({
        success: true,
        roles: validRoles,
        message: "Team roles updated.",
      });
    },
  );

  // 5. DELETE /api/teams/:id - Delete a team (Super Admin only)
  app.delete(
    "/:id",
    {
      preHandler: [requireAdmin],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;

      const team = await prisma.team.findUnique({
        where: { id },
        include: { _count: { select: { applications: true } } },
      });

      if (!team) {
        return reply.status(404).send({ error: "Team not found" });
      }

      if (team._count.applications > 0) {
        return reply.status(400).send({
          error: `Cannot delete team "${team.name}" because it has ${team._count.applications} linked induction applications. Reassign or resolve applications first.`,
        });
      }

      await prisma.team.delete({ where: { id } });

      await prisma.systemActivityLog.create({
        data: {
          userId: actor.id,
          userName: actor.name || actor.email || "Administrator",
          userRole: actor.role || "Admin",
          action: `Deleted team: "${team.name}"`,
          category: "Teams",
          type: "user-action",
          status: "Completed",
        },
      });

      return reply.send({ success: true, message: `Team "${team.name}" deleted successfully.` });
    },
  );

  // 6. POST /api/teams/:id/members - Add user(s) to team with optional position
  app.post(
    "/:id/members",
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;
      const parsed = addMembersSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const team = await prisma.team.findUnique({ where: { id } });
      if (!team) {
        return reply.status(404).send({ error: "Team not found" });
      }

      for (const userId of parsed.data.userIds) {
        const check = await canManageTeamMember(actor.id, userId, id);
        if (!check.allowed) {
          return reply.status(403).send({ error: check.reason || "Forbidden" });
        }
      }

      const isSuperAdminActor = await isSuperAdminUser(actor.id);
      if (!isSuperAdminActor) {
        const actorMembership = await prisma.teamMember.findUnique({
          where: { teamId_userId: { teamId: id, userId: actor.id } },
        });
        const actorRank = actorMembership ? getPositionRank(actorMembership.position) : 0;
        const requestedRank = getPositionRank(parsed.data.position);
        if (requestedRank >= actorRank) {
          return reply.status(403).send({
            error: "Cannot add a member with a designation equal to or higher than your own.",
          });
        }

        // Lead/Co-Lead addition requires Super Admin approval
        for (const userId of parsed.data.userIds) {
          const existingPending = await prisma.teamMemberRequest.findFirst({
            where: { teamId: id, targetUserId: userId, type: "ADD_EXISTING", status: "PENDING" },
          });
          if (!existingPending) {
            await prisma.teamMemberRequest.create({
              data: {
                teamId: id,
                type: "ADD_EXISTING",
                requestedById: actor.id,
                targetUserId: userId,
                payload: { position: parsed.data.position },
              },
            });
          }
        }
        await prisma.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Team Lead",
            userRole: actor.role || "Lead",
            action: `Requested to add ${parsed.data.userIds.length} member(s) to "${team.name}" as ${parsed.data.position}`,
            category: "Teams",
            type: "user-action",
            status: "Pending",
            details: {
              teamId: id,
              userIds: parsed.data.userIds,
              position: parsed.data.position,
              requestType: "ADD_EXISTING",
            },
          },
        });
        (request as any).activityLogged = true;
        return reply.status(202).send({
          success: true,
          pendingApproval: true,
          message: "Request sent to Super Admin for approval.",
        });
      }

      await prisma.$transaction(async (tx) => {
        for (const userId of parsed.data.userIds) {
          await tx.teamMember.deleteMany({
            where: { userId, teamId: { not: id } },
          });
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
              position: parsed.data.position,
            },
            update: {
              position: parsed.data.position,
            },
          });
        }

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Administrator",
            userRole: actor.role || "Admin",
            action: `Added ${parsed.data.userIds.length} member(s) to "${team.name}" as ${parsed.data.position}`,
            category: "Teams",
            type: "user-action",
            status: "Completed",
            details: {
              teamId: id,
              userIds: parsed.data.userIds,
              position: parsed.data.position,
            },
          },
        });
      });

      if (getPositionRank(parsed.data.position) >= 2) {
        await syncTeamRolesToLeadership(id);
      }

      (request as any).activityLogged = true;
      return reply.send({ success: true, message: "Members assigned to team." });
    },
  );

  // 6b. POST /api/teams/:id/members/new - Create/upsert User with full profile + email and add to team with position & individual roles
  app.post(
    "/:id/members/new",
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;
      const parsed = createAndAddMemberSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const team = await prisma.team.findUnique({ where: { id } });
      if (!team) {
        return reply.status(404).send({ error: "Team not found" });
      }

      const [actorPrivileged, actorAuth] = await Promise.all([
        isSystemPrivileged(actor.id),
        permissionService.getAuthorizationContext(actor.id),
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
            where: { teamId_userId: { teamId: id, userId: actor.id } },
          });
          if (!actorMembership || getPositionRank(actorMembership.position) < 2) {
            return reply.status(403).send({
              error: "Forbidden: Only Super Admin or Team Leads/Co-Leads can create and add members.",
            });
          }
        }

        const actorMembership = await prisma.teamMember.findUnique({
          where: { teamId_userId: { teamId: id, userId: actor.id } },
        });
        const actorRank = actorMembership ? getPositionRank(actorMembership.position) : 0;
        const requestedRank = getPositionRank(parsed.data.position);
        if (actorMembership && requestedRank >= actorRank) {
          return reply.status(403).send({
            error: "Cannot assign a designation equal to or higher than your own.",
          });
        }

        if (parsed.data.roleIds.length > 0) {
          const teamRoles = await prisma.teamRole.findMany({
            where: { teamId: id },
            select: { roleId: true },
          });
          const teamRoleIds = new Set(teamRoles.map((tr) => tr.roleId));
          const unauthorizedRole = parsed.data.roleIds.find((rId) => !teamRoleIds.has(rId));
          if (unauthorizedRole) {
            return reply.status(403).send({
              error:
                "Leads and Co-Leads can only assign roles that this team currently holds. Personal accesses cannot be shared.",
            });
          }
        }
      }

      const data = parsed.data;

      if (data.roleIds.length > 0 && !actorAuth.isSuperAdmin) {
        const superAdminRole = await prisma.role.findUnique({
          where: { name: "Super Admin" },
        });
        if (superAdminRole && data.roleIds.includes(superAdminRole.id)) {
          return reply.status(403).send({
            error: "Only Super Admins can assign the Super Admin role.",
          });
        }
      }

      // Non-Super-Admin (including Leads, Co-Leads, and Developers) new member creation flows to Super Admin queue
      if (!(await isSuperAdminUser(actor.id))) {
        if (!isAllowedGoogleEmail(data.email)) {
          return reply.status(400).send({
            error: "Invalid email address. Please provide a valid Google email.",
          });
        }
        const existingUser = await prisma.user.findFirst({
          where: { email: { equals: data.email, mode: "insensitive" } },
          select: { id: true },
        });
        if (existingUser) {
          return reply.status(409).send({
            error: "A user with this email already exists. Please use Add Existing User instead.",
          });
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
          return reply.status(409).send({
            error: "A pending approval request for this email already exists.",
          });
        }
        const createdRequest = await prisma.teamMemberRequest.create({
          data: {
            teamId: id,
            type: "ADD_NEW",
            requestedById: actor.id,
            payload: data as any,
          },
        });
        await prisma.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Team Lead",
            userRole: actor.role || "Lead",
            action: `Requested new user "${data.name}" (${data.email}) for "${team.name}" as ${data.position}`,
            category: "Users",
            type: "user-action",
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
          },
        });
        (request as any).activityLogged = true;
        return reply.status(202).send({
          success: true,
          pendingApproval: true,
          request: createdRequest,
          message: `Request to add ${data.name} sent to Super Admin for approval.`,
        });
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

        await tx.teamMember.deleteMany({
          where: { userId: user.id, teamId: { not: id } },
        });
        await tx.teamMember.upsert({
          where: { teamId_userId: { teamId: id, userId: user.id } },
          create: {
            teamId: id,
            userId: user.id,
            position: data.position,
          },
          update: {
            position: data.position,
          },
        });

        if (data.roleIds.length > 0) {
          const validRoles = await tx.role.findMany({
            where: { id: { in: data.roleIds } },
            select: { id: true },
          });
          if (validRoles.length > 0) {
            await tx.userRole.createMany({
              data: validRoles.map((r) => ({ userId: user.id, roleId: r.id })),
              skipDuplicates: true,
            });
          }
        }

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Administrator",
            userRole: actor.role || "Admin",
            action: `${createdNewUser ? "Created user" : "Updated & added user"} "${user.name || user.email}" (${user.email}) in "${team.name}" as ${data.position}`,
            category: "Users",
            type: "user-action",
            status: "Completed",
            details: {
              teamId: id,
              targetUserId: user.id,
              email: user.email,
              position: data.position,
              roleIds: data.roleIds,
            },
          },
        });

        return { user, createdNewUser };
      });

      (request as any).activityLogged = true;
      return reply.status(201).send({
        success: true,
        user: result.user,
        createdNewUser: result.createdNewUser,
        message: `${result.user.name || result.user.email} added to ${team.name}.`,
      });
    },
  );

  // 6c. PUT /api/teams/:id/members/:userId/roles - Update individual roles for a team member
  app.put(
    "/:id/members/:userId/roles",
    async (request, reply) => {
      const { id, userId } = request.params as { id: string; userId: string };
      const actor = (request as any).user;
      const parsed = updateMemberRolesSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const check = await canManageTeamMember(actor.id, userId, id);
      if (!check.allowed) {
        return reply.status(403).send({ error: check.reason || "Forbidden" });
      }

      const actorAuth = await permissionService.getAuthorizationContext(actor.id);
      if (!actorAuth.isSuperAdmin) {
        const [teamRoles, existingUserRoles] = await Promise.all([
          prisma.teamRole.findMany({
            where: { teamId: id },
            select: { roleId: true },
          }),
          prisma.userRole.findMany({
            where: { userId },
            select: { roleId: true },
          }),
        ]);

        const teamRoleIds = new Set(teamRoles.map((tr) => tr.roleId));
        const existingRoleIds = new Set(existingUserRoles.map((ur) => ur.roleId));
        const requestedRoleIds = new Set(parsed.data.roleIds);

        // Leads and Co-Leads can ONLY assign roles that the team currently holds
        for (const rId of requestedRoleIds) {
          if (!existingRoleIds.has(rId) && !teamRoleIds.has(rId)) {
            return reply.status(403).send({
              error:
                "Leads and Co-Leads can only assign roles that this team currently holds. Personal accesses cannot be shared.",
            });
          }
        }

        // Leads and Co-Leads cannot strip personal roles that were granted outside the team
        for (const rId of existingRoleIds) {
          if (!requestedRoleIds.has(rId) && !teamRoleIds.has(rId)) {
            return reply.status(403).send({
              error:
                "Leads and Co-Leads cannot remove personal roles that were not granted through this team.",
            });
          }
        }
      }

      const validRoles = await prisma.role.findMany({
        where: { id: { in: parsed.data.roleIds } },
        select: { id: true, name: true },
      });

      await prisma.$transaction(async (tx) => {
        await tx.userRole.deleteMany({ where: { userId } });
        if (validRoles.length > 0) {
          await tx.userRole.createMany({
            data: validRoles.map((r) => ({ userId, roleId: r.id })),
            skipDuplicates: true,
          });
        }
      });

      return reply.send({
        success: true,
        roles: validRoles,
        message: "Member roles updated.",
      });
    },
  );

  // 7. PATCH /api/teams/:id/members/:userId - Manually change a member's position inside the team
  app.patch(
    "/:id/members/:userId",
    async (request, reply) => {
      const { id, userId } = request.params as { id: string; userId: string };
      const actor = (request as any).user;
      const parsed = updateMemberPositionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const check = await canManageTeamMember(actor.id, userId, id);
      if (!check.allowed) {
        return reply.status(403).send({ error: check.reason || "Forbidden" });
      }

      if (!(await isSystemPrivileged(actor.id))) {
        const actorMembership = await prisma.teamMember.findUnique({
          where: { teamId_userId: { teamId: id, userId: actor.id } },
        });
        const actorRank = actorMembership ? getPositionRank(actorMembership.position) : 0;
        const requestedRank = getPositionRank(parsed.data.position);
        // Leads (rank >= 3) can assign any team position up to Lead; Co-Leads (rank 2) can only assign lower ranks (e.g. Member)
        const exceedsAllowed =
          actorRank >= 3 ? requestedRank > actorRank : requestedRank >= actorRank;
        if (exceedsAllowed) {
          return reply.status(403).send({
            error:
              actorRank >= 3
                ? "Cannot assign a designation higher than Lead."
                : "Co-Leads can only assign Member or lower positions.",
          });
        }
      }

      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId } },
      });

      if (!membership) {
        return reply.status(404).send({ error: "Team membership not found" });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.teamMember.update({
          where: { teamId_userId: { teamId: id, userId } },
          data: {
            position: parsed.data.position,
            ...(parsed.data.order !== undefined ? { order: parsed.data.order } : {}),
          },
          include: {
            user: { select: { id: true, name: true, email: true } },
            team: { select: { id: true, name: true } },
          },
        });

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Administrator",
            userRole: actor.role || "Admin",
            action: `Changed ${res.user.name || res.user.email}'s position in "${res.team.name}" from ${membership.position} to ${res.position}`,
            category: "Teams",
            type: "user-action",
            status: "Completed",
            details: {
              teamId: id,
              targetUserId: userId,
              previousState: { position: membership.position },
              newState: { position: res.position },
            },
          },
        });

        return res;
      });

      if (getPositionRank(updated.position) >= 2) {
        await syncTeamRolesToLeadership(id);
      }

      (request as any).activityLogged = true;
      return reply.send({
        success: true,
        member: {
          ...updated.user,
          position: updated.position,
          order: updated.order,
          teamName: updated.team.name,
        },
      });
    },
  );

  // 8. DELETE /api/teams/:id/members/:userId - Remove user from team (never deletes global User)
  app.delete(
    "/:id/members/:userId",
    async (request, reply) => {
      const { id, userId } = request.params as { id: string; userId: string };
      const actor = (request as any).user;

      const check = await canManageTeamMember(actor.id, userId, id);
      if (!check.allowed) {
        return reply.status(403).send({ error: check.reason || "Forbidden" });
      }

      const existing = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId } },
        include: {
          user: { select: { name: true, email: true } },
          team: { select: { name: true } },
        },
      });

      // Non-Super-Admin (including Leads, Co-Leads, and Developers) member removal flows to Super Admin for approval
      if (!(await isSuperAdminUser(actor.id))) {
        const existingPending = await prisma.teamMemberRequest.findFirst({
          where: { teamId: id, targetUserId: userId, type: "DELETE_MEMBER", status: "PENDING" },
        });
        if (existingPending) {
          return reply.status(409).send({
            error: "A pending removal request for this member already exists.",
          });
        }
        const createdRequest = await prisma.teamMemberRequest.create({
          data: {
            teamId: id,
            type: "DELETE_MEMBER",
            requestedById: actor.id,
            targetUserId: userId,
            payload: {
              position: existing?.position || "Member",
              userName: existing?.user?.name || null,
              userEmail: existing?.user?.email || null,
            },
          },
        });
        await prisma.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Team Lead",
            userRole: actor.role || "Lead",
            action: `Requested to remove "${existing?.user?.name || existing?.user?.email || userId}" from team`,
            category: "Teams",
            type: "user-action",
            status: "Pending",
            details: {
              teamId: id,
              requestId: createdRequest.id,
              targetUserId: userId,
              requestType: "DELETE_MEMBER",
            },
          },
        });
        (request as any).activityLogged = true;
        return reply.status(202).send({
          success: true,
          pendingApproval: true,
          request: createdRequest,
          message: `Removal request for ${existing?.user?.name || existing?.user?.email || "member"} sent to Super Admin for approval.`,
        });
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

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Administrator",
            userRole: actor.role || "Admin",
            action: `Removed ${existing?.user?.name || existing?.user?.email || userId} from "${existing?.team?.name || id}"`,
            category: "Teams",
            type: "user-action",
            status: "Completed",
            details: {
              teamId: id,
              targetUserId: userId,
              previousState: { position: existing?.position },
            },
          },
        });
      });

      (request as any).activityLogged = true;
      return reply.send({ success: true, message: "Member removed from team." });
    },
  );

  // 9. GET /api/teams/:id/activity - Team-scoped activity logs
  app.get("/:id/activity", async (request, reply) => {
    const { id } = request.params as { id: string };
    const actor = (request as any).user;

    const privileged = await isSystemPrivileged(actor.id);
    if (!privileged) {
      const membership = await prisma.teamMember.findUnique({
        where: { teamId_userId: { teamId: id, userId: actor.id } },
      });
      if (!membership) {
        return reply.status(403).send({ error: "Forbidden: Not a member of this team." });
      }
    }

    const { allowedUserIds } = await getVisibleActivityLogScope(actor.id, id);

    const logs = await prisma.systemActivityLog.findMany({
      where: {
        ...(allowedUserIds !== null ? { userId: { in: allowedUserIds } } : {}),
        details: {
          path: ["teamId"],
          equals: id,
        },
      },
      orderBy: { timestamp: "desc" },
      take: 50,
      select: {
        id: true,
        userId: true,
        userName: true,
        userRole: true,
        action: true,
        category: true,
        type: true,
        status: true,
        timestamp: true,
      },
    });

    return reply.send({ logs });
  });
};

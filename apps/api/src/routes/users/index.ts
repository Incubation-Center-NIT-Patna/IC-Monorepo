import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getPositionRole, UserPermissions } from "@repo/rbac";
import { prisma } from "@repo/database";
import { isAllowedGoogleEmail } from "@repo/auth/server";
import { requireAdminPortalAuth } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/adminAuth";
import { authorize } from "../../middleware/rbac";
import { getRequestAuthContext, permissionService, roleService } from "../../rbac";
import { getEffectiveMemberPermissions, getPositionRank } from "../../middleware/team-rbac";

const createUserSchema = z.object({
  name: z.string().min(1, "Name is required").trim(),
  email: z.string().email("Valid email is required").trim().toLowerCase(),
  phoneNumber: z.string().min(6).optional(),
  roleIds: z.array(z.string()).optional(),
  teamId: z.string().nullable().optional(),
  teamIds: z.array(z.string()).optional(),
});

const updateUserSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  phoneNumber: z.string().min(6).optional(),
  roleIds: z.array(z.string()).optional(),
  teamId: z.string().nullable().optional(),
  teamIds: z.array(z.string()).optional(),
  position: z.string().min(1).max(80).trim().optional(),
});

const banUserSchema = z.object({
  reason: z.string().min(1).optional(),
});

const safeUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) =>
      val === "" ||
      val.startsWith("https://") ||
      val.startsWith("http://") ||
      val.startsWith("/"),
    { message: "URL must start with https://, http://, or /" },
  );

const updateMeSchema = z.object({
  name: z.string().min(1, "Name is required").max(120).trim().optional(),
  phoneNumber: z.string().max(30).optional().nullable(),
  avatar: safeUrlSchema.optional().nullable(),
  image: safeUrlSchema.optional().nullable(),
  bio: z.string().max(2000).trim().optional().nullable(),
  linkedin: safeUrlSchema.optional().nullable(),
  github: safeUrlSchema.optional().nullable(),
  instagram: safeUrlSchema.optional().nullable(),
});

const listUsersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
  banned: z.enum(["true", "false"]).optional(),
  userType: z.enum(["all", "staff", "students"]).default("all"),
  sortBy: z.enum(["name", "email", "createdAt", "banned"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export async function usersRoutes(app: FastifyInstance) {
  // GET /api/users/me - current user + roles + teams (no permission check, auth only)
  app.get("/me", { preHandler: [requireAdminPortalAuth] }, async (request, reply) => {
    const sessionUser = (request as any).user;
    const [freshUser, roles, authorization] = await Promise.all([
      prisma.user.findUnique({
        where: { id: sessionUser.id },
        include: {
          teamMemberships: {
            select: {
              position: true,
              team: {
                select: {
                  id: true,
                  name: true,
                  description: true,
                },
              },
            },
          },
        },
      }),
      roleService.getUserRoles(sessionUser.id),
      getRequestAuthContext(request, sessionUser.id),
    ]);

    const user = freshUser || sessionUser;
    const teams = (freshUser?.teamMemberships || []).map((tm) => ({
      ...tm.team,
      position: tm.position,
    }));
    const isTeamAdmin = teams.some((t) => getPositionRank(t.position) >= 2);
    const primaryRole = authorization.isSuperAdmin
      ? "Super Admin"
      : roles[0]?.name || "Member";

    // Merge effective per-member team CRUD & delegated permissions into permissions list
    const permKeys = new Set<string>(authorization.permissions.map((p: any) => p.key));
    const teamPermissionsMap: Record<string, any[]> = {};
    const teamEffList = await Promise.all(
      teams.map(async (tm) => ({
        teamId: tm.id,
        effective: await getEffectiveMemberPermissions(user.id, tm.id),
      })),
    );
    for (const { teamId, effective } of teamEffList) {
      teamPermissionsMap[teamId] = effective;
      for (const eff of effective) {
        if (eff.canView) permKeys.add(`${eff.resource}:read:any`);
        if (eff.canCreate) permKeys.add(`${eff.resource}:create:any`);
        if (eff.canUpdate) permKeys.add(`${eff.resource}:update:any`);
        if (eff.canDelete) permKeys.add(`${eff.resource}:delete:any`);
        if (eff.canView && eff.canCreate && eff.canUpdate && eff.canDelete) {
          permKeys.add(`${eff.resource}:manage:any`);
        }
        for (const exc of eff.exceptionalActions || []) {
          permKeys.add(`${eff.resource}:${exc}:any`);
        }
      }
    }

    return reply.send({
      user: {
        ...user,
        avatar: user.image,
        role: primaryRole,
        teams,
      },
      roles,
      teams,
      permissions: Array.from(permKeys),
      teamPermissions: teamPermissionsMap,
      isSuperAdmin: authorization.isSuperAdmin,
      isTeamAdmin,
    });
  });

  // PUT /api/users/me & PATCH /api/users/me - update current user profile
  const handleUpdateMe = async (request: any, reply: any) => {
    const user = (request as any).user;
    const parsed = updateMeSchema.safeParse(request.body || {});
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const body = parsed.data;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.phoneNumber !== undefined ? { phoneNumber: body.phoneNumber || null } : {}),
        ...(body.avatar !== undefined || body.image !== undefined
          ? { image: body.avatar || body.image || null }
          : {}),
        ...(body.bio !== undefined ? { bio: body.bio } : {}),
        ...(body.linkedin !== undefined ? { linkedin: body.linkedin } : {}),
        ...(body.github !== undefined ? { github: body.github } : {}),
        ...(body.instagram !== undefined ? { instagram: body.instagram } : {}),
      },
    });

    const [roles, authorization, freshWithTeams] = await Promise.all([
      roleService.getUserRoles(user.id),
      permissionService.getAuthorizationContext(user.id),
      prisma.user.findUnique({
        where: { id: user.id },
        select: {
          teamMemberships: {
            select: {
              team: { select: { id: true, name: true, description: true } },
            },
          },
        },
      }),
    ]);

    const primaryRole = authorization.isSuperAdmin
      ? "Super Admin"
      : roles[0]?.name || "Member";
    const teams = (freshWithTeams?.teamMemberships || []).map((tm) => tm.team);

    // Log profile update
    await prisma.systemActivityLog.create({
      data: {
        userId: user.id,
        userName: updated.name || updated.email || "User",
        userRole: primaryRole,
        action: "Updated profile information",
        category: "Users",
        type: "user-action",
        status: "Completed",
      },
    });

    return reply.send({
      success: true,
      user: {
        ...updated,
        avatar: updated.image,
        role: primaryRole,
        teams,
      },
      roles,
      teams,
      permissions: authorization.permissions.map((p) => p.key),
      isSuperAdmin: authorization.isSuperAdmin,
    });
  };

  app.put("/me", { preHandler: [requireAdminPortalAuth] }, handleUpdateMe);
  app.patch("/me", { preHandler: [requireAdminPortalAuth] }, handleUpdateMe);

  // GET /api/users/me/roles - roles only (used by admin login for role check)
  app.get("/me/roles", { preHandler: [requireAdminPortalAuth] }, async (request, reply) => {
    const user = (request as any).user;
    const [roles, authorization] = await Promise.all([
      roleService.getUserRoles(user.id),
      permissionService.getAuthorizationContext(user.id),
    ]);
    return reply.send({ roles, isSuperAdmin: authorization.isSuperAdmin });
  });

  // GET /api/users/me/sessions - list current user's active sessions
  app.get(
    "/me/sessions",
    { preHandler: [requireAdminPortalAuth] },
    async (request, reply) => {
      const user = (request as any).user;
      const currentSession = (request as any).session;

      const sessions = await prisma.session.findMany({
        where: { userId: user.id, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          createdAt: true,
          updatedAt: true,
          ipAddress: true,
          userAgent: true,
          expiresAt: true,
        },
      });

      return reply.send({
        sessions,
        currentSessionId: currentSession?.id ?? null,
      });
    },
  );

  // DELETE /api/users/me/sessions/others - revoke all sessions except current
  app.delete(
    "/me/sessions/others",
    { preHandler: [requireAdminPortalAuth] },
    async (request, reply) => {
      const user = (request as any).user;
      const currentSession = (request as any).session;

      await prisma.session.deleteMany({
        where: {
          userId: user.id,
          id: { not: currentSession?.id },
        },
      });

      return reply.send({ success: true });
    },
  );

  // DELETE /api/users/me/sessions/:sessionId - revoke a specific session
  app.delete(
    "/me/sessions/:sessionId",
    { preHandler: [requireAdminPortalAuth] },
    async (request, reply) => {
      const user = (request as any).user;
      const { sessionId } = request.params as { sessionId: string };

      const session = await prisma.session.findFirst({
        where: { id: sessionId, userId: user.id },
      });

      if (!session) {
        return reply.status(404).send({ error: "Session not found" });
      }

      await prisma.session.delete({ where: { id: sessionId } });

      return reply.send({ success: true });
    },
  );

  // POST /api/users - Only Super Admin can add/register users
  app.post(
    "/",
    {
      preHandler: [requireAdminPortalAuth, requireAdmin],
    },
    async (request, reply) => {
      const actor = (request as any).user;

      const body = createUserSchema.safeParse(request.body);
      if (!body.success) {
        return reply.status(400).send({ error: body.error.flatten() });
      }

      const { name, email, phoneNumber, roleIds, teamId, teamIds } = body.data;
      const targetTeamId = teamId !== undefined ? teamId : teamIds?.[0];
      if (!targetTeamId) {
        return reply.status(400).send({
          error: "Team assignment is required when creating a user.",
        });
      }

      // Policy: Validate email format
      if (!isAllowedGoogleEmail(email)) {
        return reply.status(400).send({
          error: "Invalid email address. Please provide a valid Google email.",
        });
      }

      // Check if user already exists
      const existing = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
      });
      if (existing) {
        return reply.status(409).send({
          error: "A user with this email address is already registered in the system.",
        });
      }

      const user = await prisma.user.create({
        data: {
          id: crypto.randomUUID(),
          name,
          email,
          phoneNumber: phoneNumber ?? null,
          emailVerified: true,
          userType: "ADMIN_USER",
        },
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
          emailVerified: true,
          createdAt: true,
        },
      });

      if (roleIds && roleIds.length > 0) {
        const validRoles = await prisma.role.findMany({
          where: { id: { in: roleIds } },
        });
        if (validRoles.length > 0) {
          await prisma.userRole.createMany({
            data: validRoles.map((role) => ({
              userId: user.id,
              roleId: role.id,
            })),
          });
        }
      }

      const targetTeamIds = Array.from(
        new Set(
          (teamIds && teamIds.length > 0 ? teamIds : targetTeamId ? [targetTeamId] : []).filter(
            Boolean,
          ),
        ),
      );
      if (targetTeamIds.length > 0) {
        await prisma.teamMember.createMany({
          data: targetTeamIds.map((tId) => ({
            userId: user.id,
            teamId: tId,
            position: "Member",
            positionRole: "MEMBER" as const,
          })),
          skipDuplicates: true,
        });
      }

      const createdRoles = await roleService.getUserRoles(user.id);

      await prisma.systemActivityLog.create({
        data: {
          userId: actor.id,
          userName: actor.name || actor.email || "Super Admin",
          userRole: actor.role || "Super Admin",
          action: `Created user "${user.name || user.email}" (${user.email})`,
          category: "Users",
          type: "user-action",
          status: "Created",
          details: {
            targetUserId: user.id,
            email: user.email,
            teamId: targetTeamId || null,
            roleIds: createdRoles.map((r) => r.id),
          },
        },
      });
      (request as any).activityLogged = true;

      return reply.status(201).send({
        user: {
          ...user,
          roles: createdRoles,
        },
      });
    },
  );

  // GET /api/users - paginated list (Super Admin only)
  app.get(
    "/",
    {
      preHandler: [
        requireAdminPortalAuth,
        requireAdmin,
      ],
    },
    async (request, reply) => {
      const query = listUsersSchema.safeParse(request.query);
      if (!query.success) {
        return reply.status(400).send({ error: query.error.flatten() });
      }

      const { page, limit, search, banned, userType, sortBy, sortOrder } = query.data;
      const skip = (page - 1) * limit;

      const where: any = {};
      if (search) {
        where.OR = [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { phoneNumber: { contains: search } },
        ];
      }
      if (banned !== undefined) {
        where.banned = banned === "true";
      }
      if (userType === "staff") {
        where.roles = { some: {} };
      } else if (userType === "students") {
        where.roles = { none: {} };
      }

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          skip,
          take: limit,
          orderBy: { [sortBy]: sortOrder },
          select: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
            phoneNumberVerified: true,
            emailVerified: true,
            image: true,
            department: true,
            post: true,
            bio: true,
            linkedin: true,
            github: true,
            instagram: true,
            creationSource: true,
            banned: true,
            bannedAt: true,
            bannedReason: true,
            createdAt: true,
            updatedAt: true,
            roles: {
              select: {
                role: {
                  select: { id: true, name: true },
                },
              },
            },
            teamMemberships: {
              select: {
                position: true,
                team: {
                  select: {
                    id: true,
                    name: true,
                    type: true,
                    roles: {
                      select: {
                        role: {
                          select: { id: true, name: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        }),
        prisma.user.count({ where }),
      ]);

      const formatted = users.map((u) => {
        const primaryMembership = u.teamMemberships[0] || null;
        const team = primaryMembership
          ? {
              id: primaryMembership.team.id,
              name: primaryMembership.team.name,
              type: primaryMembership.team.type,
              position: primaryMembership.position,
              roles: primaryMembership.team.roles.map((tr) => tr.role),
            }
          : null;
        return {
          ...u,
          roles: u.roles.map((r) => r.role),
          team,
          teams: team ? [team] : [],
        };
      });

      return reply.send({
        users: formatted,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    },
  );

  // GET /api/users/:id - single user detail (Super Admin only)
  app.get(
    "/:id",
    {
      preHandler: [
        requireAdminPortalAuth,
        requireAdmin,
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };

      const user = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
          phoneNumberVerified: true,
          emailVerified: true,
          image: true,
          banned: true,
          bannedAt: true,
          bannedReason: true,
          createdAt: true,
          updatedAt: true,
          roles: {
            select: {
              role: {
                select: {
                  id: true,
                  name: true,
                  description: true,
                },
              },
            },
          },
          sessions: {
            where: { expiresAt: { gt: new Date() } },
            select: {
              id: true,
              createdAt: true,
              updatedAt: true,
              ipAddress: true,
              userAgent: true,
              expiresAt: true,
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!user) {
        return reply.status(404).send({ error: "User not found" });
      }

      return reply.send({
        user: {
          ...user,
          roles: user.roles.map((r) => r.role),
        },
      });
    },
  );

  // PUT /api/users/:id - update user fields (Super Admin only)
  app.put(
    "/:id",
    {
      preHandler: [
        requireAdminPortalAuth,
        requireAdmin,
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const data = updateUserSchema.safeParse(request.body);
      if (!data.success) {
        return reply.status(400).send({ error: data.error.flatten() });
      }

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ error: "User not found" });
      }

      if (
        data.data.email &&
        data.data.email.toLowerCase() !== (existing.email || "").toLowerCase() &&
        !isAllowedGoogleEmail(data.data.email)
      ) {
        return reply.status(400).send({
          error: "Invalid email address. A valid institutional Google email is required.",
        });
      }

      const actor = (request as any).user;
      const targetRoles = await roleService.getUserRoles(id);

      const targetIsSuperAdmin = targetRoles.some(
        (r) => r.name.toLowerCase() === "super admin",
      );

      // Run demotion protection BEFORE any mutation, then execute profile, role,
      // and team updates atomically in one transaction.
      const txResult = await prisma.$transaction(async (tx) => {
        if (data.data.roleIds !== undefined) {
          const superAdminRole = await tx.role.findUnique({
            where: { name: "Super Admin" },
          });

          if (
            targetIsSuperAdmin &&
            superAdminRole &&
            !data.data.roleIds.includes(superAdminRole.id)
          ) {
            const activeSuperAdminCount = await tx.userRole.count({
              where: {
                roleId: superAdminRole.id,
                userId: { not: id },
                user: { banned: false },
              },
            });
            if (activeSuperAdminCount === 0) {
              return {
                error:
                  "Protected role: Cannot remove or demote the only active Super Admin in the system.",
              } as const;
            }
          }
        }

        const updatedUser = await tx.user.update({
          where: { id },
          data: {
            name: data.data.name,
            email: data.data.email,
            phoneNumber: data.data.phoneNumber,
          },
          select: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
            updatedAt: true,
          },
        });

        if (data.data.roleIds !== undefined) {
          await tx.userRole.deleteMany({ where: { userId: id } });
          if (data.data.roleIds.length > 0) {
            await tx.userRole.createMany({
              data: data.data.roleIds.map((roleId) => ({ userId: id, roleId })),
            });
          }
        }

        if (data.data.teamIds !== undefined) {
          const requestedTeamIds = Array.from(new Set(data.data.teamIds.filter(Boolean)));
          const existingMemberships = await tx.teamMember.findMany({
            where: { userId: id },
            select: { teamId: true, position: true, order: true },
          });
          const existingMap = new Map(existingMemberships.map((m) => [m.teamId, m]));
          const toDelete = existingMemberships
            .map((m) => m.teamId)
            .filter((tId) => !requestedTeamIds.includes(tId));
          if (toDelete.length > 0) {
            await tx.teamMember.deleteMany({
              where: { userId: id, teamId: { in: toDelete } },
            });
          }
          for (const tId of requestedTeamIds) {
            if (!existingMap.has(tId)) {
              await tx.teamMember.create({
                data: {
                  teamId: tId,
                  userId: id,
                  position: data.data.position || "Member",
                  positionRole: getPositionRole(data.data.position),
                },
              });
            }
          }
        } else if (data.data.teamId !== undefined) {
          const targetTeamId = data.data.teamId ?? null;
          const currentMembership = await tx.teamMember.findFirst({
            where: { userId: id },
            select: { teamId: true, position: true, order: true },
          });
          const currentTeamId = currentMembership?.teamId ?? null;

          if (targetTeamId !== currentTeamId) {
            if (currentTeamId) {
              await tx.teamMember.deleteMany({ where: { userId: id, teamId: currentTeamId } });
            }
            if (targetTeamId) {
              const nextPosition = data.data.position || currentMembership?.position || "Member";
              await tx.teamMember.upsert({
                where: { teamId_userId: { teamId: targetTeamId, userId: id } },
                create: {
                  teamId: targetTeamId,
                  userId: id,
                  position: nextPosition,
                  positionRole: getPositionRole(nextPosition),
                  order: currentMembership?.order ?? 0,
                },
                update: {
                  position: nextPosition,
                  positionRole: getPositionRole(nextPosition),
                },
              });
            }
          } else if (
            targetTeamId &&
            data.data.position &&
            data.data.position !== currentMembership?.position
          ) {
            await tx.teamMember.update({
              where: { teamId_userId: { teamId: targetTeamId, userId: id } },
              data: {
                position: data.data.position,
                positionRole: getPositionRole(data.data.position),
              },
            });
          }
        }

        await tx.systemActivityLog.create({
          data: {
            userId: actor.id,
            userName: actor.name || actor.email || "Super Admin",
            userRole: actor.role || "Super Admin",
            action: `Updated user "${updatedUser.name || updatedUser.email}" (${updatedUser.email})`,
            category: "Users",
            type: "user-action",
            status: "Updated",
            details: {
              targetUserId: id,
              updatedFields: Object.keys(data.data),
            },
          },
        });

        return { user: updatedUser } as const;
      });

      if ("error" in txResult) {
        return reply.status(400).send({ error: txResult.error });
      }

      (request as any).activityLogged = true;

      return reply.send({ user: txResult.user });
    },
  );

  // DELETE /api/users/:id - permanently delete a user (Super Admin only)
  app.delete(
    "/:id",
    {
      preHandler: [
        requireAdminPortalAuth,
        requireAdmin,
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;

      if (actor.id === id) {
        return reply
          .status(400)
          .send({ error: "Cannot delete your own account" });
      }

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ error: "User not found" });
      }

      const targetRoles = await roleService.getUserRoles(id);

      const targetIsSuperAdmin = targetRoles.some(
        (r) => r.name.toLowerCase() === "super admin",
      );

      if (targetIsSuperAdmin) {
        const superAdminRole = await prisma.role.findUnique({
          where: { name: "Super Admin" },
        });

        if (superAdminRole) {
          const remainingSuperAdmins = await prisma.userRole.count({
            where: {
              roleId: superAdminRole.id,
              userId: { not: id },
              user: { banned: false },
            },
          });

          if (remainingSuperAdmins === 0) {
            return reply.status(400).send({
              error:
                "Protected role: Cannot delete the only active Super Admin in the system.",
            });
          }
        }
      }

      await prisma.user.delete({ where: { id } });

      await prisma.systemActivityLog.create({
        data: {
          userId: actor.id,
          userName: actor.name || actor.email || "Super Admin",
          userRole: actor.role || "Super Admin",
          action: `Deleted user "${existing.name || existing.email}" (${existing.email || id})`,
          category: "Users",
          type: "user-action",
          status: "Deleted",
          details: {
            deletedUserId: id,
            deletedEmail: existing.email,
            deletedName: existing.name,
          },
        },
      });
      (request as any).activityLogged = true;

      return reply.send({ success: true });
    },
  );

  // POST /api/users/:id/ban - ban a user (Super Admin only)
  app.post(
    "/:id/ban",
    {
      preHandler: [
        requireAdminPortalAuth,
        requireAdmin,
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const body = banUserSchema.safeParse(request.body ?? {});
      if (!body.success) {
        return reply.status(400).send({ error: body.error.flatten() });
      }

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ error: "User not found" });
      }

      const actor = (request as any).user;
      if (actor.id === id) {
        return reply.status(400).send({ error: "Cannot ban yourself" });
      }

      const targetRoles = await roleService.getUserRoles(id);

      const targetIsSuperAdmin = targetRoles.some(
        (r) => r.name.toLowerCase() === "super admin",
      );

      if (targetIsSuperAdmin) {
        const superAdminRole = await prisma.role.findUnique({
          where: { name: "Super Admin" },
        });

        if (superAdminRole) {
          const remainingSuperAdmins = await prisma.userRole.count({
            where: {
              roleId: superAdminRole.id,
              userId: { not: id },
              user: { banned: false },
            },
          });

          if (remainingSuperAdmins === 0) {
            return reply.status(400).send({
              error:
                "Protected role: Cannot suspend the only active Super Admin in the system.",
            });
          }
        }
      }

      await prisma.user.update({
        where: { id },
        data: {
          banned: true,
          bannedAt: new Date(),
          bannedReason: body.data.reason ?? null,
        },
      });

      // Invalidate all active sessions for the banned user
      await prisma.session.deleteMany({ where: { userId: id } });

      await prisma.systemActivityLog.create({
        data: {
          userId: actor.id,
          userName: actor.name || actor.email || "Super Admin",
          userRole: actor.role || "Super Admin",
          action: `Suspended user "${existing.name || existing.email}"`,
          category: "Users",
          type: "user-action",
          status: "Updated",
          details: {
            targetUserId: id,
            email: existing.email,
            reason: body.data.reason ?? null,
          },
        },
      });
      (request as any).activityLogged = true;

      return reply.send({ success: true });
    },
  );

  // DELETE /api/users/:id/ban - unban a user (Super Admin only)
  app.delete(
    "/:id/ban",
    {
      preHandler: [
        requireAdminPortalAuth,
        requireAdmin,
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ error: "User not found" });
      }

      await prisma.user.update({
        where: { id },
        data: { banned: false, bannedAt: null, bannedReason: null },
      });

      const actor = (request as any).user;
      await prisma.systemActivityLog.create({
        data: {
          userId: actor.id,
          userName: actor.name || actor.email || "Super Admin",
          userRole: actor.role || "Super Admin",
          action: `Unsuspended user "${existing.name || existing.email}"`,
          category: "Users",
          type: "user-action",
          status: "Updated",
          details: {
            targetUserId: id,
            email: existing.email,
          },
        },
      });
      (request as any).activityLogged = true;

      return reply.send({ success: true });
    },
  );

  // DELETE /api/users/:id/sessions/:sessionId - admin revokes one session of any user
  app.delete(
    "/:id/sessions/:sessionId",
    {
      preHandler: [
        requireAdminPortalAuth,
        authorize({ permission: UserPermissions.UPDATE_ANY }),
      ],
    },
    async (request, reply) => {
      const { id, sessionId } = request.params as {
        id: string;
        sessionId: string;
      };

      const session = await prisma.session.findFirst({
        where: { id: sessionId, userId: id },
      });

      if (!session) {
        return reply.status(404).send({ error: "Session not found" });
      }

      await prisma.session.delete({ where: { id: sessionId } });

      return reply.send({ success: true });
    },
  );

  // DELETE /api/users/:id/sessions - admin revokes ALL sessions of a user
  app.delete(
    "/:id/sessions",
    {
      preHandler: [
        requireAdminPortalAuth,
        authorize({ permission: UserPermissions.UPDATE_ANY }),
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ error: "User not found" });
      }

      await prisma.session.deleteMany({ where: { userId: id } });

      return reply.send({ success: true });
    },
  );
}

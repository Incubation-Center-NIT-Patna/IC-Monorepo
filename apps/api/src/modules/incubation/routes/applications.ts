import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { InductionPermissions, type PermissionDefinition } from "@repo/rbac";
import { prisma } from "@repo/database";
import { requireAdminPortalAuth } from "../../../middleware/auth";
import { requireAdmin } from "../../../middleware/adminAuth";
import { authorize } from "../../../middleware/rbac";
import { getTeamIdsWithPermission } from "../../../middleware/team-rbac";
import { getRequestAuthContext, permissionService } from "../../../rbac";
import { inductionService } from "../induction.service";
import {
  paginationQuerySchema,
  updateApplicationStatusSchema,
} from "./schemas";

async function resolvePermittedInductionTeamIds(
  request: FastifyRequest,
  userId: string,
  globalPermission: PermissionDefinition,
  teamAction: string,
): Promise<string[] | null> {
  const authz = await getRequestAuthContext(request, userId);
  if (authz.isSuperAdmin) return null;

  const hasGlobal = await permissionService.hasPermission({
    userId,
    permission: globalPermission,
  });
  if (hasGlobal) return null;

  return getTeamIdsWithPermission(userId, "induction", teamAction);
}

export const applicationRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAdminPortalAuth);

  // 1. GET /api/induction/statistics
  app.get(
    "/statistics",
    {
      preHandler: [
        authorize({ permission: InductionPermissions.APPLICATION_READ_ANY }),
      ],
    },
    async (request, reply) => {
      const user = (request as any).user;
      const { teamId } = request.query as { teamId?: string };
      const allowedTeamIds = await resolvePermittedInductionTeamIds(
        request,
        user.id,
        InductionPermissions.APPLICATION_READ_ANY,
        "view",
      );

      if (allowedTeamIds !== null && teamId && !allowedTeamIds.includes(teamId)) {
        return reply.status(403).send({ error: "Forbidden: You do not have induction access to this team." });
      }

      const stats = await inductionService.getStatistics(teamId, allowedTeamIds);
      return reply.send(stats);
    },
  );

  // 2. GET /api/induction/applications
  app.get(
    "/applications",
    {
      preHandler: [
        authorize({ permission: InductionPermissions.APPLICATION_READ_ANY }),
      ],
    },
    async (request, reply) => {
      const user = (request as any).user;
      const parsed = paginationQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const allowedTeamIds = await resolvePermittedInductionTeamIds(
        request,
        user.id,
        InductionPermissions.APPLICATION_READ_ANY,
        "view",
      );

      if (
        allowedTeamIds !== null &&
        parsed.data.teamId &&
        !allowedTeamIds.includes(parsed.data.teamId)
      ) {
        return reply.status(403).send({ error: "Forbidden: You do not have induction access to this team." });
      }

      const result = await inductionService.listApplications({
        ...parsed.data,
        allowedTeamIds,
      });
      return reply.send(result);
    },
  );

  // 3. GET /api/induction/applications/:id
  app.get(
    "/applications/:id",
    {
      preHandler: [
        authorize({ permission: InductionPermissions.APPLICATION_READ_ANY }),
      ],
    },
    async (request, reply) => {
      const user = (request as any).user;
      const { id } = request.params as { id: string };
      const application = await inductionService.getApplicationById(id);

      if (!application) {
        return reply.status(404).send({ error: "Application not found" });
      }

      const allowedTeamIds = await resolvePermittedInductionTeamIds(
        request,
        user.id,
        InductionPermissions.APPLICATION_READ_ANY,
        "view",
      );

      if (allowedTeamIds !== null && !allowedTeamIds.includes(application.teamId)) {
        return reply.status(403).send({ error: "Forbidden: Application belongs to another team." });
      }

      return reply.send({ application });
    },
  );

  // 4. PATCH /api/induction/applications/:id/status
  app.patch(
    "/applications/:id/status",
    {
      preHandler: [
        authorize({
          permission: InductionPermissions.APPLICATION_UPDATE_STATUS,
        }),
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const parsed = updateApplicationStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const user = (request as any).user;
      const allowedTeamIds = await resolvePermittedInductionTeamIds(
        request,
        user.id,
        InductionPermissions.APPLICATION_UPDATE_STATUS,
        "approve",
      );

      if (allowedTeamIds !== null) {
        const targetApp = await prisma.application.findUnique({
          where: { id },
          select: { teamId: true },
        });
        if (!targetApp) {
          return reply.status(404).send({ error: "Application not found" });
        }
        if (!allowedTeamIds.includes(targetApp.teamId)) {
          return reply.status(403).send({ error: "Forbidden: Application belongs to another team." });
        }
      }

      const updated = await inductionService.updateApplicationStatus(
        id,
        parsed.data.status,
        parsed.data.notes,
        user.id,
      );

      if (!updated) {
        return reply.status(404).send({ error: "Application not found" });
      }

      return reply.send({ success: true, application: updated });
    },
  );

  // 5. POST /api/induction/applications/:id/create-user
  // Candidate-to-User conversion: Exclusively controlled by Super Admin
  app.post(
    "/applications/:id/create-user",
    {
      preHandler: [requireAdmin],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;

      try {
        const result = await inductionService.createUserFromCandidate(id, actor);
        return reply.status(201).send({
          success: true,
          message: "User account created for candidate (pending email ownership verification).",
          ...result,
        });
      } catch (err: any) {
        const status = err?.statusCode === 409 ? 409 : 400;
        return reply.status(status).send({
          success: false,
          error: err.message || "Failed to create user account from candidate",
        });
      }
    },
  );

  // 6. POST /api/induction/candidates/:id/promote-member
  // Explicit Super-Admin-only promotion of a verified candidate to ADMIN_USER + Member role
  app.post(
    "/candidates/:id/promote-member",
    {
      preHandler: [requireAdmin],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;

      try {
        const user = await inductionService.promoteCandidateToAdminUser(id, actor);
        return reply.status(200).send({
          success: true,
          message: "Verified candidate promoted to Admin Portal Member.",
          user,
        });
      } catch (err: any) {
        const status = err?.statusCode || 400;
        return reply.status(status).send({
          success: false,
          error: err.message || "Failed to promote candidate",
        });
      }
    },
  );
};


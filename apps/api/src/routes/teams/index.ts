import type { FastifyPluginAsync } from "fastify";
import { requireAdminPortalAuth } from "../../middleware/auth";
import { logActivity } from "../../middleware/activity-logger";
import { requireAdmin } from "../../middleware/adminAuth";
import { memberPermissionsRoutes } from "./member-permissions";
import {
  addMembersSchema,
  createAndAddMemberSchema,
  createTeamSchema,
  updateMemberPositionSchema,
  updateMemberRolesSchema,
  updateTeamRolesSchema,
  updateTeamSchema,
} from "./teams.schemas";
import { teamsService, TeamsServiceError } from "./teams.service";

export const teamsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAdminPortalAuth);

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof TeamsServiceError) {
      return reply.status(error.statusCode).send({ error: error.message });
    }
    throw error;
  });

  // Nested routes for per-member CRUD permissions
  app.register(memberPermissionsRoutes, { prefix: "/:teamId/member-permissions" });

  // 0a. GET /api/teams/member-requests - Pending/reviewed member requests (Super Admin only)
  app.get("/member-requests", { preHandler: [requireAdmin] }, async (request, reply) => {
    const actor = (request as any).user;
    const query = (request.query || {}) as { status?: string; teamId?: string };
    const requests = await teamsService.listMemberRequests(actor.id, query);
    return reply.send({ requests });
  });

  // 0b. POST /api/teams/member-requests/:requestId/approve (Super Admin only)
  app.post(
    "/member-requests/:requestId/approve",
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const { requestId } = request.params as { requestId: string };
      const actor = (request as any).user;
      await teamsService.approveMemberRequest(requestId, actor.id, (entry) =>
        logActivity(request, entry),
      );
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
      await teamsService.rejectMemberRequest(requestId, actor.id, body.reviewNote, (entry) =>
        logActivity(request, entry),
      );
      return reply.send({ success: true, message: "Request rejected." });
    },
  );

  // 0. GET /api/teams/overview - Organization-wide team overview stats
  app.get("/overview", async (request, reply) => {
    const actor = (request as any).user;
    const overview = await teamsService.getOverview(actor.id);
    return reply.send(overview);
  });

  // 1. GET /api/teams - List teams
  app.get("/", async (request, reply) => {
    const actor = (request as any).user;
    const teams = await teamsService.listTeams(actor.id);
    return reply.send({ teams });
  });

  // 2. GET /api/teams/:id - Single team details
  app.get("/:id", async (request, reply) => {
    const { id } = request.params as { id: string };
    const actor = (request as any).user;
    const team = await teamsService.getTeamById(id, actor.id);
    return reply.send({ team });
  });

  // 2b. GET /api/teams/:id/available-users - Minimal user list for Leads/Co-Leads adding members
  app.get("/:id/available-users", async (request, reply) => {
    const { id } = request.params as { id: string };
    const actor = (request as any).user;
    const users = await teamsService.getAvailableUsers(id, actor.id);
    return reply.send({ users });
  });

  // 3. POST /api/teams - Create a new team (Super Admin only)
  app.post("/", { preHandler: [requireAdmin] }, async (request, reply) => {
    const parsed = createTeamSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const actor = (request as any).user;
    const team = await teamsService.createTeam(parsed.data, actor.id, (entry) =>
      logActivity(request, entry),
    );
    return reply.status(201).send({ success: true, team });
  });

  // 4. PUT /api/teams/:id - Update team details, permissions, and members + positions (Super Admin only)
  app.put("/:id", { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = updateTeamSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const actor = (request as any).user;
    const team = await teamsService.updateTeam(id, parsed.data, actor.id, (entry) =>
      logActivity(request, entry),
    );
    return reply.send({ success: true, team });
  });

  // 4b. PUT /api/teams/:id/roles - Assign/replace roles for the whole team (Super Admin only)
  app.put(
    "/:id/roles",
    { preHandler: [requireAdmin] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const actor = (request as any).user;
      const parsed = updateTeamRolesSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }
      const roles = await teamsService.updateTeamRoles(
        id,
        parsed.data.roleIds,
        actor.id,
        (entry) => logActivity(request, entry),
      );
      return reply.send({ success: true, roles, message: "Team roles updated." });
    },
  );

  // 5. DELETE /api/teams/:id - Delete a team (Super Admin only)
  app.delete("/:id", { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await teamsService.deleteTeam(id, (entry) => logActivity(request, entry));
    return reply.send({ success: true, message: "Team deleted successfully." });
  });

  // 6. POST /api/teams/:id/members - Add user(s) to team (Super Admin only)
  app.post("/:id/members", { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const actor = (request as any).user;
    const parsed = addMembersSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const result = await teamsService.addMembers(id, parsed.data, actor.id, (entry) =>
      logActivity(request, entry),
    );
    if (result.pendingApproval) {
      return reply.status(202).send({ success: true, ...result });
    }
    return reply.send({ success: true, message: result.message });
  });

  // 6b. POST /api/teams/:id/members/new - Create/upsert User and add to team (Super Admin only)
  app.post("/:id/members/new", { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const actor = (request as any).user;
    const parsed = createAndAddMemberSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const result = await teamsService.createAndAddMember(id, parsed.data, actor.id, (entry) =>
      logActivity(request, entry),
    );
    if (result.pendingApproval) {
      return reply.status(202).send({ success: true, ...result });
    }
    return reply.status(201).send({
      success: true,
      user: result.user,
      createdNewUser: result.createdNewUser,
      message: result.message,
    });
  });

  // 6c. PUT /api/teams/:id/members/:userId/roles - Update individual roles for a team member (Super Admin only)
  app.put("/:id/members/:userId/roles", { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id, userId } = request.params as { id: string; userId: string };
    const actor = (request as any).user;
    const parsed = updateMemberRolesSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const roles = await teamsService.updateMemberRoles(
      id,
      userId,
      parsed.data.roleIds,
      actor.id,
    );
    return reply.send({ success: true, roles, message: "Member roles updated." });
  });

  // 7. PATCH /api/teams/:id/members/:userId - Change a member's position inside the team (Super Admin only)
  app.patch("/:id/members/:userId", { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id, userId } = request.params as { id: string; userId: string };
    const actor = (request as any).user;
    const parsed = updateMemberPositionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.flatten() });
    }
    const member = await teamsService.updateMemberPosition(
      id,
      userId,
      parsed.data,
      actor.id,
      (entry) => logActivity(request, entry),
    );
    return reply.send({ success: true, member });
  });

  // 8. DELETE /api/teams/:id/members/:userId - Remove user from team (Super Admin only)
  app.delete("/:id/members/:userId", { preHandler: [requireAdmin] }, async (request, reply) => {
    const { id, userId } = request.params as { id: string; userId: string };
    const actor = (request as any).user;
    const result = await teamsService.removeMember(id, userId, actor.id, (entry) =>
      logActivity(request, entry),
    );
    if (result.pendingApproval) {
      return reply.status(202).send({ success: true, ...result });
    }
    return reply.send({ success: true, message: result.message });
  });

  // 9. GET /api/teams/:id/activity - Team-scoped activity logs
  app.get("/:id/activity", async (request, reply) => {
    const { id } = request.params as { id: string };
    const actor = (request as any).user;
    const logs = await teamsService.getTeamActivity(id, actor.id);
    return reply.send({ logs });
  });
};

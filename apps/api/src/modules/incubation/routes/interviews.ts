import type { FastifyPluginAsync } from "fastify";
import { InductionPermissions } from "@repo/rbac";
import { prisma } from "@repo/database";
import { requireAdminPortalAuth } from "../../../middleware/auth";
import { authorize } from "../../../middleware/rbac";
import { getTeamIdsWithPermission } from "../../../middleware/team-rbac";
import { inductionService } from "../induction.service";
import { getRequestAuthContext } from "../../../rbac";
import {
  assignInterviewerSchema,
  submitEvaluationSchema,
} from "./schemas";

export const interviewRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAdminPortalAuth);

  // 1. GET /api/induction/interviews
  app.get(
    "/interviews",
    {
      preHandler: [
        authorize({
          any: [
            InductionPermissions.EVALUATION_READ_ANY,
            InductionPermissions.EVALUATION_READ_OWN,
          ],
        }),
      ],
    },
    async (request, reply) => {
      const user = (request as any).user;
      const { applicationId, roundId, interviewerId } = request.query as {
        applicationId?: string;
        roundId?: string;
        interviewerId?: string;
      };

      const authCtx = await getRequestAuthContext(request, user.id);
      const isGlobal =
        authCtx.isSuperAdmin ||
        authCtx.permissions.some(
          (p: { key: string }) => p.key === InductionPermissions.EVALUATION_READ_ANY.key,
        );

      const teamIds = isGlobal
        ? null
        : await getTeamIdsWithPermission(user.id, "induction", "view");

      const filterInterviewerId = isGlobal || (teamIds && teamIds.length > 0) ? interviewerId : user.id;

      const interviews = await inductionService.listInterviews({
        applicationId,
        roundId,
        interviewerId: filterInterviewerId,
      });

      const scoped =
        teamIds === null || teamIds.length === 0
          ? interviews
          : interviews.filter((intv: any) =>
              teamIds.includes(intv.round?.teamId || intv.application?.teamId),
            );

      return reply.send({ interviews: scoped });
    },
  );

  // 2. POST /api/induction/interviews (Assign Interviewer)
  app.post(
    "/interviews",
    {
      preHandler: [
        authorize({ permission: InductionPermissions.INTERVIEWER_ASSIGN }),
      ],
    },
    async (request, reply) => {
      const parsed = assignInterviewerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const user = (request as any).user;
      const authCtx = await getRequestAuthContext(request, user.id);
      const isGlobalAssign =
        authCtx.isSuperAdmin ||
        authCtx.permissions.some(
          (p: { key: string }) => p.key === InductionPermissions.INTERVIEWER_ASSIGN.key,
        );

      if (!isGlobalAssign) {
        const teamIds = await getTeamIdsWithPermission(user.id, "induction", "update");
        const appRecord = await prisma.application.findUnique({
          where: { id: parsed.data.applicationId },
          select: { teamId: true },
        });
        if (!appRecord) {
          return reply.status(404).send({ error: "Application not found" });
        }
        if (!teamIds || !teamIds.includes(appRecord.teamId)) {
          return reply.status(403).send({
            error: "Forbidden: You cannot assign interviews for another team's application.",
          });
        }
      }

      try {
        const interview = await inductionService.assignInterviewer(
          parsed.data,
          user.id,
        );
        return reply.status(201).send({ success: true, interview });
      } catch (err: any) {
        const status = err?.statusCode || 400;
        return reply.status(status).send({ error: err.message });
      }
    },
  );

  // 3. GET /api/induction/interviews/:id
  app.get(
    "/interviews/:id",
    {
      preHandler: [
        authorize({
          any: [
            InductionPermissions.EVALUATION_READ_ANY,
            InductionPermissions.EVALUATION_READ_OWN,
          ],
        }),
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const user = (request as any).user;

      const interview = await inductionService.getInterviewById(id);
      if (!interview) {
        return reply.status(404).send({ error: "Interview not found" });
      }

      // Check IDOR if scoped to own or team-delegated
      const authCtx = await getRequestAuthContext(request, user.id);
      const isGlobal =
        authCtx.isSuperAdmin ||
        authCtx.permissions.some(
          (p: { key: string }) => p.key === InductionPermissions.EVALUATION_READ_ANY.key,
        );

      if (!isGlobal) {
        const teamIds = await getTeamIdsWithPermission(user.id, "induction", "view");
        const interviewTeamId = (interview as any).round?.teamId || (interview as any).application?.teamId;
        const hasTeamScope = teamIds && interviewTeamId && teamIds.includes(interviewTeamId);
        if (!hasTeamScope && interview.InterviewerId !== user.id) {
          return reply
            .status(403)
            .send({ error: "Forbidden: You are not assigned to this interview" });
        }
      }

      return reply.send({ interview });
    },
  );

  // 4. POST /api/induction/interviews/:id/evaluate (Submit / Save Draft Evaluation)
  app.post(
    "/interviews/:id/evaluate",
    {
      preHandler: [
        authorize({
          any: [
            InductionPermissions.EVALUATION_CREATE_ANY,
            InductionPermissions.EVALUATION_CREATE_OWN,
            InductionPermissions.EVALUATION_UPDATE_ANY,
            InductionPermissions.EVALUATION_UPDATE_OWN,
          ],
        }),
      ],
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const user = (request as any).user;

      const parsed = submitEvaluationSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.flatten() });
      }

      const interview = await inductionService.getInterviewById(id);
      if (!interview) {
        return reply.status(404).send({ error: "Interview not found" });
      }

      // IDOR guard: check global, team-delegated, or interviewer ownership
      const authCtx = await getRequestAuthContext(request, user.id);
      const isGlobal =
        authCtx.isSuperAdmin ||
        authCtx.permissions.some(
          (p: { key: string }) =>
            p.key === InductionPermissions.EVALUATION_CREATE_ANY.key ||
            p.key === InductionPermissions.EVALUATION_UPDATE_ANY.key,
        );

      if (!isGlobal) {
        const teamIds = await getTeamIdsWithPermission(user.id, "induction", "update");
        const interviewTeamId = (interview as any).round?.teamId || (interview as any).application?.teamId;
        const hasTeamScope = teamIds && interviewTeamId && teamIds.includes(interviewTeamId);
        if (!hasTeamScope && interview.InterviewerId !== user.id) {
          return reply.status(403).send({
            error: "Forbidden: You can only evaluate candidates assigned to you",
          });
        }
      }

      try {
        const result = await inductionService.submitEvaluation(
          id,
          parsed.data,
          user.id,
        );
        return reply.send({ success: true, ...result });
      } catch (err: any) {
        return reply.status(400).send({ error: err.message });
      }
    },
  );
};


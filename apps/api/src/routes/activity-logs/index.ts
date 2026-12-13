import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@repo/database";
import { requireAdminPortalAuth } from "../../middleware/auth";
import { logActivity } from "../../middleware/activity-logger";
import { getVisibleActivityLogScope } from "../../middleware/team-rbac";

export const activityLogsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAdminPortalAuth);

  // 1. GET /api/activity-logs
  // - Super Admin: everyone's logs
  // - Lead: own logs + logs in their team(s) by Co-Leads and Members of that team
  // - Co-Lead: own logs + logs in their team(s) by Members of that team
  // - Member: own activity only
  app.get("/", async (request, reply) => {
    const actor = (request as any).user;
    const { scope, teamFilters } = await getVisibleActivityLogScope(actor.id);

    const {
      category,
      search,
      sortBy = "timestamp",
      sortOrder = "desc",
      page = "1",
      limit = "50",
    } = request.query as {
      category?: string;
      search?: string;
      sortBy?: string;
      sortOrder?: string;
      page?: string;
      limit?: string;
    };

    const take = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (pageNum - 1) * take;

    const conditions: any[] = [];
    if (scope !== "all") {
      const scopeOr: any[] = [{ userId: actor.id }];
      for (const tf of teamFilters) {
        scopeOr.push({
          teamId: tf.teamId,
          userId: { in: tf.userIds },
        });
      }
      conditions.push({ OR: scopeOr });
    }
    if (category && category.toLowerCase() !== "all") {
      conditions.push({ category: { equals: category, mode: "insensitive" as const } });
    }
    if (search && search.trim()) {
      const q = search.trim();
      conditions.push({
        OR: [
          { userName: { contains: q, mode: "insensitive" as const } },
          { userRole: { contains: q, mode: "insensitive" as const } },
          { action: { contains: q, mode: "insensitive" as const } },
          { category: { contains: q, mode: "insensitive" as const } },
          { status: { contains: q, mode: "insensitive" as const } },
        ],
      });
    }

    const where: any = conditions.length > 0 ? { AND: conditions } : {};

    const SORT_FIELD_MAP: Record<string, string> = {
      timestamp: "timestamp",
      user: "userName",
      role: "userRole",
      action: "action",
      category: "category",
      status: "status",
    };
    const orderField = SORT_FIELD_MAP[sortBy] || "timestamp";
    const orderDir = sortOrder === "asc" ? "asc" : "desc";

    const [logs, total] = await Promise.all([
      prisma.systemActivityLog.findMany({
        where,
        orderBy: { [orderField]: orderDir },
        take,
        skip,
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
      }),
      prisma.systemActivityLog.count({ where }),
    ]);

    if (scope === "all" && pageNum === 1 && take >= 20) {
      await logActivity(request, {
        action: "Viewed system-wide audit activity logs",
        category: "Activity Logs",
        type: "audit-access",
        status: "Completed",
        details: { scope, page: pageNum, limit: take },
      }).catch(() => {});
    }

    const formattedLogs = logs.map((l) => ({
      id: l.id,
      userId: l.userId,
      teamId: l.teamId,
      user: l.userName,
      role: l.userRole,
      resource: l.resource,
      action: l.action,
      targetEntity: l.targetEntity,
      targetId: l.targetId,
      category: l.category,
      type: l.type,
      status: l.status,
      timestamp: l.timestamp.toISOString(),
    }));

    return reply.send({
      scope,
      logs: formattedLogs,
      pagination: {
        page: parseInt(page, 10) || 1,
        limit: take,
        total,
        totalPages: Math.ceil(total / take),
      },
    });
  });
};

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@repo/database";
import { requireAuth } from "../../middleware/auth";
import { getVisibleActivityLogScope } from "../../middleware/team-rbac";

export const activityLogsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth);

  // 1. GET /api/activity-logs
  // - Super Admin: everyone's logs
  // - Lead: own + co-leads + team members in their teams
  // - Co-Lead: own + team members in their teams
  // - Member: own activity only
  app.get("/", async (request, reply) => {
    const actor = (request as any).user;
    const { scope, allowedUserIds } = await getVisibleActivityLogScope(actor.id);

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
    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * take;

    const where: any = {};
    if (allowedUserIds !== null) {
      where.userId = { in: allowedUserIds };
    }
    if (category && category.toLowerCase() !== "all") {
      where.category = { equals: category, mode: "insensitive" as const };
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { userName: { contains: q, mode: "insensitive" as const } },
        { userRole: { contains: q, mode: "insensitive" as const } },
        { action: { contains: q, mode: "insensitive" as const } },
        { category: { contains: q, mode: "insensitive" as const } },
        { status: { contains: q, mode: "insensitive" as const } },
      ];
    }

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
          userName: true,
          userRole: true,
          action: true,
          category: true,
          type: true,
          status: true,
          timestamp: true,
        },
      }),
      prisma.systemActivityLog.count({ where }),
    ]);

    const formattedLogs = logs.map((l) => ({
      id: l.id,
      userId: l.userId,
      user: l.userName,
      role: l.userRole,
      action: l.action,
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

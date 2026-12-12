import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@repo/database";
import { requireAuth } from "../../middleware/auth";
import { getVisibleActivityLogScope } from "../../middleware/team-rbac";

export const dashboardRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth);

  app.get("/stats", async (request, reply) => {
    const user = (request as any).user;
    const activityScope = await getVisibleActivityLogScope(user.id);

    const [
      totalUsers,
      activeNotices,
      incubationGroups,
      upcomingEvents,
      teamMemberGroups,
      pendingQueries,
      applicationGroups,
      recentQueries,
      recentActivities,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.cmsNotice.count({ where: { active: true } }),
      prisma.cmsIncubation.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.cmsEvent.count({ where: { status: "Upcoming" } }),
      prisma.cmsTeamMember.groupBy({
        by: ["category"],
        _count: { _all: true },
      }),
      prisma.cmsQuery.count({ where: { status: "New" } }),
      prisma.application.groupBy({
        by: ["currentStatus"],
        _count: { _all: true },
      }),
      prisma.cmsQuery.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          domain: true,
          stage: true,
          message: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.systemActivityLog.findMany({
        where:
          activityScope.allowedUserIds !== null
            ? { userId: { in: activityScope.allowedUserIds } }
            : undefined,
        orderBy: { timestamp: "desc" },
        take: 5,
        select: {
          id: true,
          userName: true,
          userRole: true,
          action: true,
          category: true,
          type: true,
          status: true,
          timestamp: true,
        },
      }),
    ]);

    const totalIncubations = incubationGroups.reduce((sum, g) => sum + g._count._all, 0);
    const graduatedStartups =
      incubationGroups.find((g) => g.status === "Graduated")?._count._all ?? 0;

    const totalMentors =
      teamMemberGroups.find((g) => g.category === "faculty")?._count._all ?? 0;
    const totalStudents =
      teamMemberGroups.find((g) => g.category === "student")?._count._all ?? 0;

    const totalApplications = applicationGroups.reduce((sum, g) => sum + g._count._all, 0);
    const shortlistedApplications =
      applicationGroups.find((g) => g.currentStatus === "SHORTLISTED")?._count._all ?? 0;
    const acceptedApplications =
      applicationGroups.find((g) => g.currentStatus === "ACCEPTED")?._count._all ?? 0;
    const pendingApplications =
      applicationGroups.find((g) => g.currentStatus === "PENDING")?._count._all ?? 0;

    return reply.send({
      // CMS Stats
      activeNotices,
      totalIncubations,
      graduatedStartups,
      upcomingEvents,
      totalMentors,
      totalStudents,
      pendingQueries,
      // User & Candidate Stats
      totalUsers,
      totalApplications,
      shortlistedApplications,
      acceptedApplications,
      pendingApplications,
      // Read-only Queries preview for Dashboard
      recentQueries: recentQueries.map((q) => ({
        ...q,
        createdAt: q.createdAt.toISOString(),
      })),
      // Recent Activities preview (scoped by user hierarchy)
      recentActivities: recentActivities.map((a) => ({
        id: a.id,
        user: a.userName,
        role: a.userRole,
        action: a.action,
        category: a.category,
        type: a.type,
        status: a.status,
        timestamp: a.timestamp.toISOString(),
      })),
    });
  });
};

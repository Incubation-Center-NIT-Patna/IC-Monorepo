import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@repo/database";
import { requireAuth } from "../../middleware/auth";
import { hasAnyTeamPermission } from "../../middleware/team-rbac";
import { permissionService } from "../../rbac";

async function canReadCmsQueries(userId: string): Promise<boolean> {
  const auth = await permissionService.getAuthorizationContext(userId);
  if (auth.isSuperAdmin) return true;
  const keys = new Set(auth.permissions.map((p) => p.key));
  if (
    keys.has("cms:read:any") ||
    keys.has("cms:manage:any") ||
    keys.has("cms_queries:read:any") ||
    keys.has("cms_queries:manage:any") ||
    keys.has("manage:queries")
  ) {
    return true;
  }
  return hasAnyTeamPermission(userId, "cms_queries", "view");
}

export const dashboardRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAuth);

  app.get("/stats", async (request, reply) => {
    const user = (request as any).user;
    const hasQueriesRead = await canReadCmsQueries(user.id);

    const [
      totalUsers,
      activeNotices,
      incubationGroups,
      upcomingEvents,
      teamMemberGroups,
      pendingQueries,
      applicationGroups,
      recentQueries,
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
          ...(hasQueriesRead ? { phone: true, message: true } : {}),
          domain: true,
          stage: true,
          status: true,
          createdAt: true,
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
    });
  });
};

import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@repo/database";
import { requireAdminPortalAuth } from "../../middleware/auth";
import {
  getTeamIdsWithPermission,
  hasAnyTeamPermission,
} from "../../middleware/team-rbac";
import { getRequestAuthContext } from "../../rbac";

async function canReadCmsSection(
  userId: string,
  keys: Set<string>,
  isSuperAdmin: boolean,
  section: string,
): Promise<boolean> {
  if (isSuperAdmin) return true;
  if (
    keys.has("cms:read:any") ||
    keys.has("cms:manage:any") ||
    keys.has(`cms_${section}:read:any`) ||
    keys.has(`cms_${section}:manage:any`) ||
    keys.has(`manage:${section}`)
  ) {
    return true;
  }
  return hasAnyTeamPermission(userId, `cms_${section}`, "view");
}

export const dashboardRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAdminPortalAuth);

  app.get("/stats", async (request, reply) => {
    const user = (request as any).user;
    const auth = await getRequestAuthContext(request, user.id);
    const keys = new Set<string>(
      (auth.permissions as Array<{ key: string }>).map((p) => p.key),
    );

    const hasGlobalInduction =
      auth.isSuperAdmin || keys.has("induction_application:read:any");
    const inductionTeamIds = hasGlobalInduction
      ? null
      : await getTeamIdsWithPermission(user.id, "induction", "view");
    const canReadInduction =
      hasGlobalInduction || (inductionTeamIds !== null && inductionTeamIds.length > 0);

    const canReadUsers = auth.isSuperAdmin || keys.has("user:read:any");

    const [
      canReadQueries,
      canReadNotices,
      canReadIncubations,
      canReadEvents,
      canReadCmsTeam,
    ] = await Promise.all([
      canReadCmsSection(user.id, keys, auth.isSuperAdmin, "queries"),
      canReadCmsSection(user.id, keys, auth.isSuperAdmin, "notices"),
      canReadCmsSection(user.id, keys, auth.isSuperAdmin, "incubations"),
      canReadCmsSection(user.id, keys, auth.isSuperAdmin, "events"),
      canReadCmsSection(user.id, keys, auth.isSuperAdmin, "team"),
    ]);

    const hasAnyDashboardAccess =
      canReadUsers ||
      canReadInduction ||
      canReadQueries ||
      canReadNotices ||
      canReadIncubations ||
      canReadEvents ||
      canReadCmsTeam;

    if (!hasAnyDashboardAccess) {
      return reply.status(403).send({
        error: "Forbidden: You do not have permission to view dashboard statistics.",
      });
    }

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
      canReadUsers ? prisma.user.count() : Promise.resolve(null),
      canReadNotices
        ? prisma.cmsNotice.count({ where: { active: true } })
        : Promise.resolve(null),
      canReadIncubations
        ? prisma.cmsIncubation.groupBy({ by: ["status"], _count: { _all: true } })
        : Promise.resolve(null),
      canReadEvents
        ? prisma.cmsEvent.count({ where: { status: "Upcoming" } })
        : Promise.resolve(null),
      canReadCmsTeam
        ? prisma.cmsTeamMember.groupBy({ by: ["category"], _count: { _all: true } })
        : Promise.resolve(null),
      canReadQueries
        ? prisma.cmsQuery.count({ where: { status: "New" } })
        : Promise.resolve(null),
      canReadInduction
        ? prisma.application.groupBy({
            by: ["currentStatus"],
            where:
              inductionTeamIds !== null
                ? { teamId: { in: inductionTeamIds } }
                : undefined,
            _count: { _all: true },
          })
        : Promise.resolve(null),
      canReadQueries
        ? prisma.cmsQuery.findMany({
            orderBy: { createdAt: "desc" },
            take: 5,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              message: true,
              domain: true,
              stage: true,
              status: true,
              createdAt: true,
            },
          })
        : Promise.resolve(null),
    ]);

    const payload: Record<string, unknown> = {};

    if (activeNotices !== null) payload.activeNotices = activeNotices;
    if (incubationGroups !== null) {
      payload.totalIncubations = incubationGroups.reduce(
        (sum, g) => sum + g._count._all,
        0,
      );
      payload.graduatedStartups =
        incubationGroups.find((g) => g.status === "Graduated")?._count._all ?? 0;
    }
    if (upcomingEvents !== null) payload.upcomingEvents = upcomingEvents;
    if (teamMemberGroups !== null) {
      payload.totalMentors =
        teamMemberGroups.find((g) => g.category === "faculty")?._count._all ?? 0;
      payload.totalStudents =
        teamMemberGroups.find((g) => g.category === "student")?._count._all ?? 0;
    }
    if (pendingQueries !== null) payload.pendingQueries = pendingQueries;
    if (totalUsers !== null) payload.totalUsers = totalUsers;
    if (applicationGroups !== null) {
      payload.totalApplications = applicationGroups.reduce(
        (sum, g) => sum + g._count._all,
        0,
      );
      payload.shortlistedApplications =
        applicationGroups.find((g) => g.currentStatus === "SHORTLISTED")?._count
          ._all ?? 0;
      payload.acceptedApplications =
        applicationGroups.find((g) => g.currentStatus === "ACCEPTED")?._count
          ._all ?? 0;
      payload.pendingApplications =
        applicationGroups.find((g) => g.currentStatus === "PENDING")?._count
          ._all ?? 0;
    }
    if (recentQueries !== null) {
      payload.recentQueries = recentQueries.map((q) => ({
        ...q,
        createdAt: q.createdAt.toISOString(),
      }));
    }

    return reply.send(payload);
  });
};

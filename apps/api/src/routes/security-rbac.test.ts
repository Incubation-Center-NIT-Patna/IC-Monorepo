import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { prisma } from "@repo/database";
import { auth } from "@repo/auth/server";
import { FUNCTIONAL_MODULES, getPositionRank, getPositionRole, SystemRoles } from "@repo/rbac";
import { rolesRoutes } from "./roles";
import { teamsRoutes } from "./teams";
import { dashboardRoutes } from "./dashboard";
import { activityLogsRoutes } from "./activity-logs";
import { cmsRoutes } from "../modules/main-website/cms.routes";
import { applicationRoutes } from "../modules/incubation/routes/applications";
import { systemSettingsRoutes } from "./settings";
import { permissionService, roleService } from "../rbac";
import {
  getVisibleActivityLogScope,
  hasTeamPermission,
  isSystemPrivileged,
} from "../middleware/team-rbac";

const restorers: Array<() => void> = [];

function stubMethod<T extends Record<string, any>>(
  obj: T,
  key: keyof T,
  impl: (...args: any[]) => any,
) {
  const original = obj[key];
  (obj as any)[key] = impl;
  restorers.push(() => {
    (obj as any)[key] = original;
  });
}

function mockSession(userId: string, opts: { banned?: boolean; name?: string } = {}) {
  mock.method(auth.api, "getSession", async () => {
    if (opts.banned) {
      return {
        session: { id: "sess-banned", expiresAt: new Date(Date.now() + 60_000) },
        user: {
          id: userId,
          name: opts.name || "Banned User",
          email: `${userId}@nitp.ac.in`,
          banned: true,
        },
      } as any;
    }
    return {
      session: { id: `sess-${userId}`, expiresAt: new Date(Date.now() + 60_000) },
      user: {
        id: userId,
        name: opts.name || userId,
        email: `${userId}@nitp.ac.in`,
        banned: false,
      },
    } as any;
  });
}

describe("RBAC, Multi-Team, Activity Isolation & Security Suite", () => {
  afterEach(() => {
    while (restorers.length > 0) {
      restorers.pop()?.();
    }
    mock.restoreAll();
  });

  it("1. Enforces strictly 8 functional modules and non-privileged Developer role in @repo/rbac", () => {
    assert.equal(FUNCTIONAL_MODULES.length, 8);
    assert.deepEqual(
      FUNCTIONAL_MODULES.map((m) => m.id),
      [
        "cms_incubations",
        "induction",
        "cms_notices",
        "cms_faqs",
        "cms_queries",
        "cms_talks",
        "cms_events",
        "cms_gallery",
      ],
    );

    const devRole = SystemRoles.find((r) => r.name === "Developer");
    assert.ok(devRole);
    assert.equal(devRole.isSuperAdmin, false);
    assert.ok(
      devRole.permissions.every(
        (p) => p.resource === "settings" || p.resource === "analytics",
      ),
    );
  });

  it("2. Rejects banned accounts at requireAuth (401)", async () => {
    mockSession("banned-user-1", { banned: true });

    const app = Fastify();
    await app.register(dashboardRoutes, { prefix: "/api/dashboard" });

    const res = await app.inject({ method: "GET", url: "/api/dashboard/stats" });
    assert.equal(res.statusCode, 401);
    await app.close();
  });

  it("3. Denies dashboard stats & PII to normal users with no permissions (403)", async () => {
    mockSession("normal-user");
    mock.method(permissionService, "getAuthorizationContext", async () => ({
      userId: "normal-user",
      isSuperAdmin: false,
      permissions: [],
    }));
    stubMethod(prisma.teamMember, "findMany", async () => []);

    const app = Fastify();
    await app.register(dashboardRoutes, { prefix: "/api/dashboard" });

    const res = await app.inject({ method: "GET", url: "/api/dashboard/stats" });
    assert.equal(res.statusCode, 403);
    await app.close();
  });

  it("4. Blocks Developer from global system privilege bypass (isSystemPrivileged = false)", async () => {
    stubMethod(prisma.userRole, "findFirst", async () => null);
    const privileged = await isSystemPrivileged("dev-user-1");
    assert.equal(privileged, false);
  });

  it("5. Denies non-CMS users from reading /api/cms/stats (403)", async () => {
    mockSession("eval-only-user");
    mock.method(permissionService, "getAuthorizationContext", async () => ({
      userId: "eval-only-user",
      isSuperAdmin: false,
      permissions: [
        { key: "user:read:own", resource: "user", action: "read", scope: "own" },
      ],
    }));
    stubMethod(prisma.teamMember, "findMany", async () => []);

    const app = Fastify();
    await app.register(cmsRoutes, { prefix: "/api/cms" });

    const res = await app.inject({ method: "GET", url: "/api/cms/stats" });
    assert.equal(res.statusCode, 403);
    await app.close();
  });

  it("6. Denies Leads and Co-Leads from team/member/position management (403)", async () => {
    mockSession("team-lead-1");
    mock.method(roleService, "getUserRoles", async () => [
      { id: "role-member", name: "Member", description: "", isSystem: true },
    ]);

    const app = Fastify();
    await app.register(teamsRoutes, { prefix: "/api/teams" });

    const createRes = await app.inject({
      method: "POST",
      url: "/api/teams",
      payload: { name: "Unauthorized Team" },
    });
    assert.equal(createRes.statusCode, 403);

    const addMemberRes = await app.inject({
      method: "POST",
      url: "/api/teams/team-a/members",
      payload: { userIds: ["u-2"], position: "Member" },
    });
    assert.equal(addMemberRes.statusCode, 403);

    const patchPosRes = await app.inject({
      method: "PATCH",
      url: "/api/teams/team-a/members/u-2",
      payload: { position: "Lead" },
    });
    assert.equal(patchPosRes.statusCode, 403);

    const removeRes = await app.inject({
      method: "DELETE",
      url: "/api/teams/team-a/members/u-2",
    });
    assert.equal(removeRes.statusCode, 403);

    await app.close();
  });

  it("7. Denies non-Super-Admins from global role management & candidate conversion (403)", async () => {
    mockSession("lead-user");
    mock.method(permissionService, "getAuthorizationContext", async () => ({
      userId: "lead-user",
      isSuperAdmin: false,
      permissions: [],
    }));
    mock.method(permissionService, "hasPermission", async () => false);
    mock.method(roleService, "getUserRoles", async () => [
      { id: "role-member", name: "Member", description: "", isSystem: true },
    ]);

    const app = Fastify();
    await app.register(rolesRoutes, { prefix: "/api/roles" });
    await app.register(applicationRoutes, { prefix: "/api/induction" });

    const roleCreateRes = await app.inject({
      method: "POST",
      url: "/api/roles",
      payload: { name: "Shadow Admin" },
    });
    assert.equal(roleCreateRes.statusCode, 403);

    const convertRes = await app.inject({
      method: "POST",
      url: "/api/induction/applications/app-1/create-user",
    });
    assert.equal(convertRes.statusCode, 403);

    await app.close();
  });

  it("8. Enforces multi-team position independence and blocks cross-team induction IDOR", async () => {
    // User is LEAD in team-a, MEMBER in team-b
    assert.equal(getPositionRole("Lead"), "LEAD");
    assert.equal(getPositionRole("Co-Lead"), "CO_LEAD");
    assert.equal(getPositionRole("Member"), "MEMBER");
    assert.equal(getPositionRank("Professor in Charge"), 3);

    mockSession("multi-team-user");
    mock.method(permissionService, "getAuthorizationContext", async () => ({
      userId: "multi-team-user",
      isSuperAdmin: false,
      permissions: [],
    }));
    mock.method(permissionService, "hasPermission", async () => false);
    stubMethod(prisma.userRole, "findFirst", async () => null);
    stubMethod(prisma.teamMember, "findMany", async () => [
      { teamId: "team-a" },
      { teamId: "team-b" },
    ]);
    stubMethod(prisma.teamMember, "findUnique", async (args: any) => {
      if (args.where.teamId_userId.teamId === "team-a") {
        return { position: "Lead" } as any;
      }
      return { position: "Member" } as any;
    });
    stubMethod(prisma.teamPermission, "findFirst", async (args: any) => {
      if (args.where.teamId === "team-a") return { permissionId: "perm-ind" } as any;
      return null;
    });
    stubMethod(prisma.teamMemberPermission, "findUnique", async () => null);
    stubMethod(prisma.permissionDelegation, "findMany", async () => []);

    // Allowed in team-a (LEAD + teamPermission)
    assert.equal(
      await hasTeamPermission("multi-team-user", "team-a", "induction", "view"),
      true,
    );
    // Denied in team-b (only MEMBER, no direct/delegated perm)
    assert.equal(
      await hasTeamPermission("multi-team-user", "team-b", "induction", "view"),
      false,
    );

    const app = Fastify();
    await app.register(applicationRoutes, { prefix: "/api/induction" });

    // Cross-team stats request for team-b must be 403
    const statsRes = await app.inject({
      method: "GET",
      url: "/api/induction/statistics?teamId=team-b",
    });
    assert.equal(statsRes.statusCode, 403);

    // Cross-team application detail for team-b must be 403
    stubMethod(prisma.application, "findUnique", async () => ({
      id: "app-team-b",
      teamId: "team-b",
      candidate: null,
      student: null,
      team: { id: "team-b", interviewRounds: [] },
      interviews: [],
    }) as any);

    const detailRes = await app.inject({
      method: "GET",
      url: "/api/induction/applications/app-team-b",
    });
    assert.equal(detailRes.statusCode, 403);

    await app.close();
  });

  it("9. Enforces revoked and expired delegations (denied when expired or revoked)", async () => {
    stubMethod(prisma.userRole, "findFirst", async () => null);
    stubMethod(prisma.teamMember, "findUnique", async () => ({ position: "Co-Lead" }) as any);
    stubMethod(prisma.teamMemberPermission, "findUnique", async () => ({
      canView: false,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
      exceptionalActions: [],
      expiresAt: new Date(Date.now() - 60_000), // expired
    }) as any);
    // Query filters revokedAt: null & expiresAt > now, so DB returns []
    stubMethod(prisma.permissionDelegation, "findMany", async () => []);

    const allowed = await hasTeamPermission("colead-1", "team-a", "cms_events", "view");
    assert.equal(allowed, false);
  });

  it("10. Isolates activity logs by team context for multi-team users and Co-Leads", async () => {
    stubMethod(prisma.userRole, "findFirst", async () => null);
    stubMethod(prisma.teamMember, "findMany", async (args: any) => {
      if (args.where.userId === "colead-a") {
        return [{ teamId: "team-a", position: "Co-Lead" }] as any;
      }
      return [
        { teamId: "team-a", userId: "lead-a", position: "Lead" },
        { teamId: "team-a", userId: "colead-a", position: "Co-Lead" },
        { teamId: "team-a", userId: "colead-a2", position: "Co-Lead" },
        { teamId: "team-a", userId: "member-a1", position: "Member" },
      ] as any;
    });

    const scope = await getVisibleActivityLogScope("colead-a");
    assert.equal(scope.scope, "co_lead");
    assert.equal(scope.teamFilters.length, 1);
    const filter0 = scope.teamFilters[0]!;
    assert.equal(filter0.teamId, "team-a");
    assert.ok(filter0.userIds.includes("member-a1"));
    assert.ok(filter0.userIds.includes("colead-a"));
    // Must NOT include Lead or other Co-Leads
    assert.ok(!filter0.userIds.includes("lead-a"));
    assert.ok(!filter0.userIds.includes("colead-a2"));

    mockSession("colead-a");
    let capturedWhere: any = null;
    stubMethod(prisma.systemActivityLog, "findMany", async (args: any) => {
      capturedWhere = args.where;
      return [];
    });
    stubMethod(prisma.systemActivityLog, "count", async () => 0);

    const app = Fastify();
    await app.register(activityLogsRoutes, { prefix: "/api/activity-logs" });
    const res = await app.inject({ method: "GET", url: "/api/activity-logs" });
    assert.equal(res.statusCode, 200);
    // Verify query pairs teamId with userId rather than filtering by userId alone
    const serialized = JSON.stringify(capturedWhere);
    assert.ok(serialized.includes('"teamId":"team-a"'));
    await app.close();
  });

  it("11. Validates settings payloads with Zod", async () => {
    mockSession("super-admin-1");
    mock.method(permissionService, "getAuthorizationContext", async () => ({
      userId: "super-admin-1",
      isSuperAdmin: true,
      permissions: [],
    }));

    const app = Fastify();
    await app.register(systemSettingsRoutes, { prefix: "/api/settings" });

    const invalidKeyRes = await app.inject({
      method: "PUT",
      url: "/api/settings/bad%20key!",
      payload: { value: "x" },
    });
    assert.equal(invalidKeyRes.statusCode, 400);

    await app.close();
  });
});

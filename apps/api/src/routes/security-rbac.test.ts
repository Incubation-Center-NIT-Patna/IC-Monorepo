import crypto from "node:crypto";
import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { prisma } from "@repo/database";
import {
  auth,
  isAllowedGoogleEmail,
  parseAllowedGoogleDomains,
} from "@repo/auth/server";
import {
  FUNCTIONAL_MODULES,
  getPositionRank,
  getPositionRole,
  isCanonicalSuperAdminRole,
  SystemRoles,
} from "@repo/rbac";
import { validateEnv } from "../env";
import { requireAdmin } from "../middleware/adminAuth";
import { teamsService } from "./teams/teams.service";
import { rolesRoutes } from "./roles";
import { teamsRoutes } from "./teams";
import { usersRoutes } from "./users";
import { dashboardRoutes } from "./dashboard";
import { participantRoutes } from "./events/participant";
import { activityLogsRoutes } from "./activity-logs";
import { cmsRoutes } from "../modules/main-website/cms.routes";
import { applicationRoutes } from "../modules/incubation/routes/applications";
import { publicCandidateVerificationRoutes } from "../modules/incubation/routes/public-verification";
import { inductionService } from "../modules/incubation/induction.service";
import { systemSettingsRoutes } from "./settings";
import { permissionService, roleService } from "../rbac";
import { PrismaPermissionRepository } from "../repositories/prisma-permission.repository";
import { mailer } from "../lib/mailer";
import {
  canDelegatePermission,
  canRevokePermission,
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

function mockSession(
  userId: string,
  opts: {
    banned?: boolean;
    name?: string;
    userType?: "ADMIN_USER" | "CANDIDATE" | "EVENT_PARTICIPANT";
    missingDbUser?: boolean;
  } = {},
) {
  const userType = opts.userType ?? "ADMIN_USER";
  stubMethod(prisma.user, "findUnique", async () => {
    if (opts.missingDbUser) return null;
    return {
      userType,
      banned: Boolean(opts.banned),
    };
  });
  stubMethod(auth.api, "getSession", async () => {
    if (opts.banned) {
      return {
        session: { id: "sess-banned", expiresAt: new Date(Date.now() + 60_000) },
        user: {
          id: userId,
          name: opts.name || "Banned User",
          email: `${userId}@nitp.ac.in`,
          banned: true,
          userType,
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
        userType,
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
        return { position: "Lead", positionRole: "LEAD" } as any;
      }
      return { position: "Member", positionRole: "MEMBER" } as any;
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
        return [{ teamId: "team-a", position: "Co-Lead", positionRole: "CO_LEAD" }] as any;
      }
      return [
        { teamId: "team-a", userId: "lead-a", position: "Lead", positionRole: "LEAD" },
        { teamId: "team-a", userId: "colead-a", position: "Co-Lead", positionRole: "CO_LEAD" },
        { teamId: "team-a", userId: "colead-a2", position: "Co-Lead", positionRole: "CO_LEAD" },
        { teamId: "team-a", userId: "member-a1", position: "Member", positionRole: "MEMBER" },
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

  it("12. Isolates global AuthorizationContext from team roles and permissions", async () => {
    const repo = new PrismaPermissionRepository(prisma);
    // Only direct UserRole is queried; even if user has no global roles, team perms cannot leak
    stubMethod(prisma.userRole, "findMany", async () => [
      {
        role: {
          name: "Member",
          isSystem: true,
          permissions: [],
        },
      },
    ]);

    const ctx = await repo.getAuthorizationContext("user-with-team-only");
    assert.equal(ctx.isSuperAdmin, false);
    assert.equal(ctx.permissions.length, 0);

    // Non-system role named "Super Admin" cannot grant isSuperAdmin
    stubMethod(prisma.userRole, "findMany", async () => [
      {
        role: {
          name: "Super Admin",
          isSystem: false,
          permissions: [],
        },
      },
    ]);
    const fakeCtx = await repo.getAuthorizationContext("user-with-fake-role");
    assert.equal(fakeCtx.isSuperAdmin, false);
  });

  it("13. Blocks Lead and Co-Lead from delegating or revoking permissions", async () => {
    stubMethod(prisma.userRole, "findFirst", async () => null);
    const delCheck = await canDelegatePermission(
      "lead-a",
      "team-a",
      "cms_notices",
      { canView: true, canCreate: false, canUpdate: false, canDelete: false },
      "member-a1",
    );
    assert.equal(delCheck.allowed, false);

    const revCheck = await canRevokePermission("lead-a", "team-a", "member-a1");
    assert.equal(revCheck.allowed, false);

    mockSession("lead-a");
    stubMethod(roleService, "getUserRoles", async () => [
      { id: "role-member", name: "Member", description: "", isSystem: true },
    ]);

    const app = Fastify();
    await app.register(teamsRoutes, { prefix: "/api/teams" });

    const putPermRes = await app.inject({
      method: "PUT",
      url: "/api/teams/team-a/member-permissions/member-a1",
      payload: { permissions: [{ resource: "cms_notices", canView: true }] },
    });
    assert.equal(putPermRes.statusCode, 403);

    const delegateRes = await app.inject({
      method: "POST",
      url: "/api/teams/team-a/member-permissions/member-a1/delegate",
      payload: { resource: "cms_notices", canView: true },
    });
    assert.equal(delegateRes.statusCode, 403);

    await app.close();
  });

  it("14. Rejects cross-team interview round and cross-team interviewer assignments", async () => {
    stubMethod(permissionService, "getAuthorizationContext", async () => ({
      userId: "super-admin-1",
      isSuperAdmin: true,
      permissions: [],
    }));

    // Round belongs to team-b while application belongs to team-a
    stubMethod(prisma.application, "findUnique", async () => ({
      id: "app-a",
      teamId: "team-a",
      student: null,
      candidate: { name: "Candidate A" },
    }) as any);
    stubMethod(prisma.interviewRound, "findUnique", async () => ({
      id: "round-b",
      teamId: "team-b",
      roundName: "Round B",
    }) as any);
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "int-1",
      name: "Interviewer",
      email: "int@nitp.ac.in",
      banned: false,
    }) as any);

    await assert.rejects(
      () =>
        inductionService.assignInterviewer(
          { applicationId: "app-a", roundId: "round-b", interviewerId: "int-1" },
          "super-admin-1",
        ),
      /does not belong to the application's team/,
    );

    // Same team round, but interviewer is NOT a member of team-a
    stubMethod(prisma.interviewRound, "findUnique", async () => ({
      id: "round-a",
      teamId: "team-a",
      roundName: "Round A",
    }) as any);
    stubMethod(prisma.teamMember, "findUnique", async () => null);

    await assert.rejects(
      () =>
        inductionService.assignInterviewer(
          { applicationId: "app-a", roundId: "round-a", interviewerId: "outsider-1" },
          "super-admin-1",
        ),
      /not an active member of the application's team/,
    );
  });

  it("15. Candidate conversion hides raw token, handles email failure, and verifies atomically", async () => {
    const rawToken = crypto.randomBytes(32).toString("hex");
    const validHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    let storedUserVerified = false;
    let storedHash: string | null = validHash;
    let storedVerifiedAt: Date | null = null;

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        candidate: {
          findUnique: async (args: any) =>
            args.where.claimTokenHash === storedHash
              ? {
                  id: "cand-1",
                  email: "cand@nitp.ac.in",
                  claimTokenHash: storedHash,
                  claimTokenExpiresAt: new Date(Date.now() + 60_000),
                  emailVerifiedAt: storedVerifiedAt,
                  linkedUser: {
                    id: "user-cand-1",
                    email: "cand@nitp.ac.in",
                    banned: false,
                    emailVerified: storedUserVerified,
                  },
                }
              : null,
          updateMany: async () => {
            if (!storedHash || storedVerifiedAt) return { count: 0 };
            storedHash = null;
            storedVerifiedAt = new Date();
            return { count: 1 };
          },
        },
        user: {
          update: async () => {
            storedUserVerified = true;
            return { id: "user-cand-1", emailVerified: true };
          },
        },
      };
      return fn(tx);
    });

    const app = Fastify();
    await app.register(publicCandidateVerificationRoutes, { prefix: "/api/public" });

    // Valid token verifies and consumes token
    const okRes = await app.inject({
      method: "POST",
      url: "/api/public/candidate-verification/verify",
      payload: { token: rawToken },
    });
    assert.equal(okRes.statusCode, 200);
    assert.equal(storedUserVerified, true);
    assert.equal(storedHash, null);

    // Reusing consumed token fails
    const reuseRes = await app.inject({
      method: "POST",
      url: "/api/public/candidate-verification/verify",
      payload: { token: rawToken },
    });
    assert.equal(reuseRes.statusCode, 400);

    // Resend returns generic non-enumerating 200 even when SMTP is not configured
    stubMethod(prisma.candidate, "findFirst", async () => null);
    stubMethod(mailer, "isConfigured", () => false);
    const resendRes = await app.inject({
      method: "POST",
      url: "/api/public/candidate-verification/resend",
      payload: { email: "unknown@nitp.ac.in" },
    });
    assert.equal(resendRes.statusCode, 200);

    await app.close();
  });

  it("16. Better Auth session.create.before enforces userType === ADMIN_USER for Admin Portal", async () => {
    const hook = (auth as any).options?.databaseHooks?.session?.create?.before;
    assert.ok(typeof hook === "function", "session.create.before hook must exist");

    const googleCtx = { path: "/callback/google", headers: new Headers({ origin: "http://localhost:3007" }) };
    const forgedEmailCtx = { path: "/sign-in/email", headers: new Headers({ origin: "http://localhost:3006" }) };

    // 1. Verified ADMIN_USER with permitted @nitp.ac.in email and linked Google account succeeds
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "u-admin",
      email: "admin@nitp.ac.in",
      emailVerified: true,
      banned: false,
      userType: "ADMIN_USER",
    }));
    stubMethod(prisma.account, "findFirst", async () => ({ id: "acc-google-1" }));
    await assert.doesNotReject(() => hook({ userId: "u-admin" }, googleCtx));

    // 2. ADMIN_USER using email/password is rejected even with forged Events Portal Origin header
    await assert.rejects(() => hook({ userId: "u-admin" }, forgedEmailCtx));

    // 3. ADMIN_USER without a linked Google account is rejected
    stubMethod(prisma.account, "findFirst", async () => null);
    await assert.rejects(() => hook({ userId: "u-admin" }, googleCtx));

    // 4. Unverified ADMIN_USER is rejected
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "u-admin-unverified",
      email: "admin2@nitp.ac.in",
      emailVerified: false,
      banned: false,
      userType: "ADMIN_USER",
    }));
    stubMethod(prisma.account, "findFirst", async () => ({ id: "acc-google-2" }));
    await assert.rejects(() => hook({ userId: "u-admin-unverified" }, googleCtx));

    // 5. Verified CANDIDATE with @nitp.ac.in or external email is rejected even with forged Origin
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "u-cand-nitp",
      email: "cand@nitp.ac.in",
      emailVerified: true,
      banned: false,
      userType: "CANDIDATE",
    }));
    await assert.rejects(() => hook({ userId: "u-cand-nitp" }, forgedEmailCtx));

    stubMethod(prisma.user, "findUnique", async () => ({
      id: "u-cand-ext",
      email: "cand@gmail.com",
      emailVerified: true,
      banned: false,
      userType: "CANDIDATE",
    }));
    await assert.rejects(() => hook({ userId: "u-cand-ext" }, googleCtx));

    // 6. Verified EVENT_PARTICIPANT can establish a session for Events Portal (Admin APIs reject with 403 in Test 17)
    stubMethod(prisma.user, "findUnique", async () => ({
      id: "u-part",
      email: "part@gmail.com",
      emailVerified: true,
      banned: false,
      userType: "EVENT_PARTICIPANT",
    }));
    await assert.doesNotReject(() => hook({ userId: "u-part" }, forgedEmailCtx));
  });

  it("17. Admin Portal middleware rejects CANDIDATE and EVENT_PARTICIPANT sessions with 403 while Events Portal keeps working", async () => {
    const app = Fastify();
    await app.register(dashboardRoutes, { prefix: "/api/dashboard" });
    await app.register(usersRoutes, { prefix: "/api/users" });
    await app.register(applicationRoutes, { prefix: "/api/induction" });
    await app.register(participantRoutes, { prefix: "/api/events/participant" });

    // Missing DB user is rejected (401) even if session claims ADMIN_USER
    mockSession("ghost-admin", { userType: "ADMIN_USER", missingDbUser: true });
    const ghostRes = await app.inject({ method: "GET", url: "/api/dashboard/stats" });
    assert.equal(ghostRes.statusCode, 401);

    // Candidate session rejected on /api/dashboard/stats, /api/users/me, /api/induction/applications
    mockSession("cand-1", { userType: "CANDIDATE" });
    stubMethod(prisma.user, "findUnique", async () => ({
      userType: "CANDIDATE",
      banned: false,
    }));

    const dashCand = await app.inject({ method: "GET", url: "/api/dashboard/stats" });
    assert.equal(dashCand.statusCode, 403);

    const meCand = await app.inject({ method: "GET", url: "/api/users/me" });
    assert.equal(meCand.statusCode, 403);

    const indCand = await app.inject({ method: "GET", url: "/api/induction/applications" });
    assert.equal(indCand.statusCode, 403);

    // Event participant rejected on Admin Portal APIs
    mockSession("part-1", { userType: "EVENT_PARTICIPANT" });
    stubMethod(prisma.user, "findUnique", async () => ({
      userType: "EVENT_PARTICIPANT",
      banned: false,
    }));

    const dashPart = await app.inject({ method: "GET", url: "/api/dashboard/stats" });
    assert.equal(dashPart.statusCode, 403);

    const mePart = await app.inject({ method: "GET", url: "/api/users/me" });
    assert.equal(mePart.statusCode, 403);

    // Events Portal participant route remains functional for EVENT_PARTICIPANT
    stubMethod(prisma.eventParticipant, "findUnique", async () => ({
      id: "ep-1",
      eventId: "evt-1",
      userId: "part-1",
      role: "PARTICIPANT",
    }));
    const eventsPart = await app.inject({
      method: "GET",
      url: "/api/events/participant/evt-1/me",
    });
    assert.equal(eventsPart.statusCode, 200);

    await app.close();
  });

  it("18. Candidate creation creates CANDIDATE with no Member role, verification does not grant Admin role, and Super Admin promotion is explicit", async () => {
    let createdUserData: any = null;
    let userRoleCreated = false;

    stubMethod(prisma.application, "findUnique", async () => ({
      id: "app-cand-2",
      currentStatus: "ACCEPTED",
      teamId: "team-a",
      studentId: null,
      candidate: {
        id: "cand-2",
        name: "Candidate Two",
        email: "cand2@nitp.ac.in",
        phone: "9876543210",
        branch: "CSE",
        linkedUserId: null,
      },
      student: null,
      team: { id: "team-a", name: "Tech" },
    }));
    stubMethod(mailer, "sendCandidateVerificationEmail", async () => {});

    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        user: {
          findFirst: async () => null,
          create: async ({ data }: any) => {
            createdUserData = data;
            return { ...data };
          },
        },
        role: {
          findUnique: async () => ({ id: "role-member", name: "Member" }),
        },
        userRole: {
          findMany: async () => [],
          create: async () => {
            userRoleCreated = true;
            return {};
          },
        },
        candidate: {
          updateMany: async () => ({ count: 1 }),
        },
        application: {
          update: async () => ({}),
        },
        teamMember: {
          findFirst: async () => null,
        },
        systemActivityLog: {
          create: async () => ({}),
        },
      };
      return fn(tx);
    });

    await inductionService.createUserFromCandidate("app-cand-2", {
      id: "super-admin-1",
      name: "Super Admin",
    });
    assert.equal(createdUserData.userType, "CANDIDATE");
    assert.equal(createdUserData.emailVerified, false);
    assert.equal(userRoleCreated, false);

    // Explicit promotion requires emailVerified and @nitp.ac.in
    let promotedUserType: string | null = null;
    let promotedRoleAssigned = false;
    stubMethod(prisma, "$transaction", async (fn: any) => {
      const tx = {
        candidate: {
          findUnique: async () => ({
            id: "cand-2",
            applications: [{ teamId: "team-a" }],
            linkedUser: {
              id: "user-cand-2",
              email: "cand2@nitp.ac.in",
              name: "Candidate Two",
              emailVerified: true,
              userType: "CANDIDATE",
              banned: false,
            },
          }),
        },
        user: {
          update: async ({ data }: any) => {
            promotedUserType = data.userType;
            return { id: "user-cand-2", email: "cand2@nitp.ac.in", name: "Candidate Two", emailVerified: true, userType: data.userType };
          },
        },
        role: {
          findUnique: async () => ({ id: "role-member", name: "Member" }),
        },
        userRole: {
          findMany: async () => [],
          upsert: async () => {
            promotedRoleAssigned = true;
            return {};
          },
        },
        teamMember: { findFirst: async () => null },
        systemActivityLog: { create: async () => ({}) },
      };
      return fn(tx);
    });

    const promoted = await inductionService.promoteCandidateToAdminUser("cand-2", {
      id: "super-admin-1",
      name: "Super Admin",
    });
    assert.equal(promoted.userType, "ADMIN_USER");
    assert.equal(promotedUserType, "ADMIN_USER");
    assert.equal(promotedRoleAssigned, true);

    // Unverified candidate cannot be promoted
    stubMethod(prisma, "$transaction", async (fn: any) =>
      fn({
        candidate: {
          findUnique: async () => ({
            id: "cand-unverified",
            applications: [],
            linkedUser: {
              id: "u-unv",
              email: "unv@nitp.ac.in",
              name: "Unverified",
              emailVerified: false,
              userType: "CANDIDATE",
              banned: false,
            },
          }),
        },
      }),
    );
    await assert.rejects(
      () => inductionService.promoteCandidateToAdminUser("cand-unverified", { id: "super-admin-1", name: "Super Admin" }),
      /verify their email/i,
    );

    // External email candidate cannot be promoted to Admin Portal
    stubMethod(prisma, "$transaction", async (fn: any) =>
      fn({
        candidate: {
          findUnique: async () => ({
            id: "cand-ext",
            applications: [],
            linkedUser: {
              id: "u-ext",
              email: "cand@gmail.com",
              name: "External",
              emailVerified: true,
              userType: "CANDIDATE",
              banned: false,
            },
          }),
        },
      }),
    );
    await assert.rejects(
      () => inductionService.promoteCandidateToAdminUser("cand-ext", { id: "super-admin-1", name: "Super Admin" }),
      /not eligible/i,
    );

    // Non-Super-Admin cannot invoke POST /api/induction/candidates/:id/promote-member (403)
    const app = Fastify();
    await app.register(applicationRoutes, { prefix: "/api/induction" });
    mockSession("lead-1", { userType: "ADMIN_USER" });
    stubMethod(permissionService, "getAuthorizationContext", async () => ({
      userId: "lead-1",
      isSuperAdmin: false,
      permissions: [],
    }));
    const unauthPromoRes = await app.inject({
      method: "POST",
      url: "/api/induction/candidates/cand-2/promote-member",
    });
    assert.equal(unauthPromoRes.statusCode, 403);
    await app.close();
  });

  it("19. Blocks custom non-system roles named SUPER_ADMIN / Super Admin from impersonating Super Admin", async () => {
    for (const fakeName of ["SUPER_ADMIN", "Super Admin", "super_admin", "  Super   Admin  "]) {
      assert.equal(isCanonicalSuperAdminRole({ name: fakeName, isSystem: false }), false);
    }
    assert.equal(isCanonicalSuperAdminRole({ name: "Super Admin", isSystem: true }), true);

    // requireAdmin rejects user holding custom isSystem:false role named SUPER_ADMIN
    stubMethod(roleService, "getUserRoles", async () => [
      { id: "custom-sa", name: "SUPER_ADMIN", description: "Fake", isSystem: false, permissions: [] },
    ]);
    let statusCode = 200;
    const fakeReply: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      send() {
        return this;
      },
    };
    await requireAdmin({ user: { id: "attacker-1" } } as any, fakeReply);
    assert.equal(statusCode, 403);

    // POST /api/roles rejects creating a custom role named SUPER_ADMIN
    const app = Fastify();
    await app.register(rolesRoutes, { prefix: "/api/roles" });
    mockSession("super-admin-1", { userType: "ADMIN_USER" });
    stubMethod(permissionService, "getAuthorizationContext", async () => ({
      userId: "super-admin-1",
      isSuperAdmin: true,
      permissions: [],
    }));
    const createRes = await app.inject({
      method: "POST",
      url: "/api/roles",
      payload: { name: "SUPER_ADMIN", description: "Impersonation" },
    });
    assert.equal(createRes.statusCode, 400);

    // PUT /api/roles/:id rejects renaming a custom role to Super_Admin
    stubMethod(prisma.role, "findUnique", async () => ({
      id: "custom-role-1",
      name: "Editor",
      isSystem: false,
    }));
    const renameRes = await app.inject({
      method: "PUT",
      url: "/api/roles/custom-role-1",
      payload: { name: "Super_Admin" },
    });
    assert.equal(renameRes.statusCode, 400);

    await app.close();
  });

  it("20. Team-scoped updateMemberRoles writes TeamMemberPermission only and never mutates global UserRole or other teams", async () => {
    let userRoleMutated = false;
    let deletedTeamPermWhere: any = null;
    let createdTeamPermRows: any[] = [];

    stubMethod(prisma.userRole, "findFirst", async () => ({ roleId: "super-admin-role" }));
    stubMethod(prisma.teamMember, "findUnique", async () => ({ teamId: "team-a", userId: "member-1" }));
    stubMethod(permissionService, "getAuthorizationContext", async () => ({
      userId: "super-admin-1",
      isSuperAdmin: true,
      permissions: [],
    }));
    stubMethod(prisma, "$transaction", async (fn: any) =>
      fn({
        role: {
          findMany: async () => [
            {
              id: "role-faq",
              name: "FAQ Editor",
              isSystem: false,
              permissions: [
                { permission: { resource: "faqs", action: "read" } },
                { permission: { resource: "faqs", action: "update" } },
              ],
            },
          ],
        },
        userRole: {
          deleteMany: async () => {
            userRoleMutated = true;
            return { count: 0 };
          },
          createMany: async () => {
            userRoleMutated = true;
            return { count: 0 };
          },
        },
        teamMemberPermission: {
          deleteMany: async ({ where }: any) => {
            deletedTeamPermWhere = where;
            return { count: 1 };
          },
          createMany: async ({ data }: any) => {
            createdTeamPermRows = data;
            return { count: data.length };
          },
        },
      }),
    );

    const updated = await teamsService.updateMemberRoles(
      "team-a",
      "member-1",
      ["role-faq"],
      "super-admin-1",
    );

    assert.equal(updated.length, 1);
    assert.equal(userRoleMutated, false);
    assert.deepEqual(deletedTeamPermWhere, { teamId: "team-a", userId: "member-1" });
    assert.equal(createdTeamPermRows.length, 1);
    assert.equal(createdTeamPermRows[0].teamId, "team-a");
    assert.equal(createdTeamPermRows[0].resource, "faqs");
    assert.equal(createdTeamPermRows[0].canView, true);
    assert.equal(createdTeamPermRows[0].canUpdate, true);
  });

  it("21. Enforces fail-closed Google domain validation and production EVENTS_PORTAL_URL env validation", () => {
    // Domain parsing defaults to nitp.ac.in when unset, empty, or whitespace-only
    assert.deepEqual(parseAllowedGoogleDomains(undefined), ["nitp.ac.in"]);
    assert.deepEqual(parseAllowedGoogleDomains(""), ["nitp.ac.in"]);
    assert.deepEqual(parseAllowedGoogleDomains("   "), ["nitp.ac.in"]);
    assert.deepEqual(parseAllowedGoogleDomains("nitp.ac.in, @Partner.EDU"), ["nitp.ac.in", "partner.edu"]);

    // Email validation fails closed on empty domains, external domains, and malformed emails
    assert.equal(isAllowedGoogleEmail("user@nitp.ac.in", []), false);
    assert.equal(isAllowedGoogleEmail("user@nitp.ac.in", parseAllowedGoogleDomains("")), true);
    assert.equal(isAllowedGoogleEmail("USER@NITP.AC.IN", parseAllowedGoogleDomains("   ")), true);
    assert.equal(isAllowedGoogleEmail("user@gmail.com", parseAllowedGoogleDomains("")), false);
    assert.equal(isAllowedGoogleEmail("user@partner.edu", parseAllowedGoogleDomains("nitp.ac.in, partner.edu")), true);
    assert.equal(isAllowedGoogleEmail("not-an-email"), false);
    assert.equal(isAllowedGoogleEmail("@nitp.ac.in"), false);
    assert.equal(isAllowedGoogleEmail("a@b@nitp.ac.in"), false);

    // Production env validation requires EVENTS_PORTAL_URL
    const baseProdEnv = {
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://ic:pw@localhost:5432/ic",
      JWT_SECRET: "a".repeat(32),
      BETTER_AUTH_SECRET: "b".repeat(32),
      BETTER_AUTH_URL: "https://api.nitp.ac.in/api/auth",
      GOOGLE_CLIENT_ID: "cid",
      GOOGLE_CLIENT_SECRET: "csecret",
      GOOGLE_URL: "https://api.nitp.ac.in/api/auth/callback/google",
      ADMIN_PORTAL_URL: "https://admin.nitp.ac.in",
      CORS_ORIGIN: "https://admin.nitp.ac.in,https://events.nitp.ac.in",
      GEMINI_API_KEY: "gem-key",
    };

    const missingEvents = validateEnv(baseProdEnv);
    assert.equal(missingEvents.success, false);

    const validProd = validateEnv({
      ...baseProdEnv,
      EVENTS_PORTAL_URL: "https://events.nitp.ac.in",
    });
    assert.equal(validProd.success, true);
  });
});

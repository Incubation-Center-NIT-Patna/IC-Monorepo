import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { prisma } from "@repo/database";
import { auth } from "@repo/auth/server";
import { rolesRoutes } from "./index";
import { roleService, permissionService } from "../../rbac";

describe("GET /api/roles", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it("returns 200 for a Super Admin with no team", async () => {
    mock.method(auth.api, "getSession", async () => ({
      session: { id: "sess-1" },
      user: {
        id: "super-admin-1",
        name: "Super Admin",
        email: "admin@example.com",
        image: null,
        banned: false,
        department: null,
        post: null,
      },
    }));

    // Super Admin has system role, but zero team memberships
    mock.method(permissionService, "getAuthorizationContext", async () => ({
      userId: "super-admin-1",
      isSuperAdmin: true,
      permissions: [],
    }));
    mock.method(roleService, "listRoles", async () => [
      { id: "role-super-admin", name: "Super Admin", description: "Full access", isSystem: true },
    ]);

    const app = Fastify();
    await app.register(rolesRoutes, { prefix: "/api/roles" });

    const res = await app.inject({
      method: "GET",
      url: "/api/roles",
    });

    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.roles.length, 1);
    assert.equal(body.roles[0].name, "Super Admin");

    await app.close();
  });

  it("returns 403 for an unprivileged user with no team or permissions", async () => {
    mock.method(auth.api, "getSession", async () => ({
      session: { id: "sess-2" },
      user: {
        id: "member-1",
        name: "Regular Member",
        email: "member@example.com",
        image: null,
        banned: false,
        department: null,
        post: null,
      },
    }));

    mock.method(permissionService, "getAuthorizationContext", async () => ({
      userId: "member-1",
      isSuperAdmin: false,
      permissions: [],
    }));
    mock.method(permissionService, "hasPermission", async () => false);

    const app = Fastify();
    await app.register(rolesRoutes, { prefix: "/api/roles" });

    const res = await app.inject({
      method: "GET",
      url: "/api/roles",
    });

    assert.equal(res.statusCode, 403);
    await app.close();
  });
});

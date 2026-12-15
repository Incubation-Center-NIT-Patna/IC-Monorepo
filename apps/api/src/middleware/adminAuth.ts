import type { FastifyRequest, FastifyReply } from "fastify";
import { isCanonicalSuperAdminRole } from "@repo/rbac";
import { roleService } from "../rbac";

/**
 * Middleware that requires the authenticated user to be a Super Admin.
 * Must be used AFTER requireAdminPortalAuth (which sets request.user).
 */
export async function requireAdmin(request: FastifyRequest, reply: FastifyReply) {
  const user = (request as any).user;

  if (!user) {
    return reply.status(401).send({ error: "Unauthorized" });
  }

  // Use the centralized RBAC service and require canonical system Super Admin role
  const roles = await roleService.getUserRoles(user.id);

  const isSuperAdmin = roles.some((role) => isCanonicalSuperAdminRole(role));

  if (!isSuperAdmin) {
    return reply.status(403).send({ error: "Forbidden: Super Admin access required" });
  }
}

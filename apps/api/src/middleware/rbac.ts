import type { FastifyRequest, FastifyReply } from "fastify";
import type { PermissionDefinition } from "@repo/rbac";
import { getRequestAuthContext, permissionService } from "../rbac";
import { hasAnyTeamPermission } from "./team-rbac";

export interface AuthorizeOptions {
  all?: PermissionDefinition[];
  any?: PermissionDefinition[];
  permission?: PermissionDefinition;
}

const TEAM_INDUCTION_ACTION_MAP: Record<string, string> = {
  "induction_application:read:any": "view",
  "induction_application:update:any": "approve",
  "induction_evaluation:read:any": "view",
  "induction_evaluation:read:own": "view",
  "induction_evaluation:create:any": "create",
  "induction_evaluation:create:own": "create",
  "induction_evaluation:update:any": "update",
  "induction_evaluation:update:own": "update",
  "induction_interview:assign:any": "update",
};

async function hasPermissionOrTeamDelegation(
  userId: string,
  permission: PermissionDefinition,
): Promise<boolean> {
  const allowed = await permissionService.hasPermission({ userId, permission });
  if (allowed) return true;

  const teamAction = TEAM_INDUCTION_ACTION_MAP[permission.key];
  if (teamAction) {
    return hasAnyTeamPermission(userId, "induction", teamAction);
  }
  return false;
}

export function authorize(options: AuthorizeOptions) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = (request as any).user;

    if (!user) {
      return reply.status(401).send({ error: "Unauthorized" });
    }

    const authz = await getRequestAuthContext(request, user.id);
    if (authz.isSuperAdmin) {
      return;
    }

    if (options.all && options.all.length > 0) {
      const checks = await Promise.all(
        options.all.map((p) => hasPermissionOrTeamDelegation(user.id, p)),
      );
      if (checks.some((ok) => !ok)) {
        return reply
          .status(403)
          .send({ error: "Forbidden: Missing required permissions" });
      }
    }

    if (options.any && options.any.length > 0) {
      const checks = await Promise.all(
        options.any.map((p) => hasPermissionOrTeamDelegation(user.id, p)),
      );
      if (!checks.some(Boolean)) {
        return reply
          .status(403)
          .send({ error: "Forbidden: Missing required permission" });
      }
    }

    if (options.permission) {
      const allowed = await hasPermissionOrTeamDelegation(
        user.id,
        options.permission,
      );

      if (!allowed) {
        return reply
          .status(403)
          .send({ error: "Forbidden: Missing required permission" });
      }
    }
  };
}

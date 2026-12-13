import type { PrismaClient } from "@repo/database";
import {
  type PermissionDefinition,
  type PermissionRepository,
  type PermissionAction,
  type PermissionScope,
  type AuthorizationContext,
} from "@repo/rbac";

export class PrismaPermissionRepository implements PermissionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Resolves strictly global, system-level authorization for `userId` from
   * direct `UserRole` assignments only.
   *
   * Team-scoped permissions (`TeamPermission`, `TeamMemberPermission`,
   * `PermissionDelegation`, `TeamRole`) are never merged into global scope.
   */
  async getAuthorizationContext(userId: string): Promise<AuthorizationContext> {
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId },
      select: {
        role: {
          select: {
            name: true,
            isSystem: true,
            permissions: {
              select: {
                permission: {
                  select: {
                    resource: true,
                    action: true,
                    scope: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const permissionMap = new Map<string, PermissionDefinition>();
    let isSuperAdmin = false;

    const addPerm = (p: { resource: string; action: string; scope: string }) => {
      const permission: PermissionDefinition = {
        resource: p.resource,
        action: p.action as PermissionAction,
        scope: p.scope.toLowerCase() as PermissionScope,
        get key() {
          return `${this.resource}:${this.action}:${this.scope}`;
        },
      };
      permissionMap.set(permission.key, permission);
    };

    for (const userRole of userRoles) {
      const normRole = userRole.role.name.trim().toLowerCase();
      if (userRole.role.isSystem && normRole === "super admin") {
        isSuperAdmin = true;
      }

      for (const rolePermission of userRole.role.permissions) {
        addPerm(rolePermission.permission);
      }
    }

    return {
      userId,
      permissions: [...permissionMap.values()],
      isSuperAdmin,
    };
  }
}

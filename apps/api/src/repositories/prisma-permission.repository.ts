import type { PrismaClient } from "@repo/database";
import {
  getPositionRank,
  type PermissionDefinition,
  type PermissionRepository,
  type PermissionAction,
  type PermissionScope,
  type AuthorizationContext,
} from "@repo/rbac";

export class PrismaPermissionRepository implements PermissionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getAuthorizationContext(userId: string): Promise<AuthorizationContext> {
    const now = new Date();
    const [userRoles, teamMemberships, memberPerms, delegations] = await Promise.all([
      this.prisma.userRole.findMany({
        where: {
          userId,
        },
        select: {
          role: {
            select: {
              name: true,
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
      }),
      this.prisma.teamMember.findMany({
        where: {
          userId,
        },
        select: {
          position: true,
          team: {
            select: {
              name: true,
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
              roles: {
                select: {
                  role: {
                    select: {
                      name: true,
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
              },
            },
          },
        },
      }),
      this.prisma.teamMemberPermission.findMany({
        where: {
          userId,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
      this.prisma.permissionDelegation.findMany({
        where: {
          toUserId: userId,
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
    ]);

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

    // 1. Direct User Roles
    for (const userRole of userRoles) {
      const normRole = userRole.role.name.trim().toLowerCase();
      if (normRole === "super admin" || normRole === "super_admin") {
        isSuperAdmin = true;
      }

      for (const rolePermission of userRole.role.permissions) {
        addPerm(rolePermission.permission);
      }
    }

    // 2. Team-Based Permissions (TBAC) & Team-Assigned Roles
    // Only Lead-tier designations (rank >= 3: Lead, Secretary, President, etc.)
    // automatically inherit all permissions/roles held by their team.
    // Co-Leads and Members only receive access explicitly granted by Lead/Co-Lead/Super Admin.
    for (const tm of teamMemberships) {
      if (getPositionRank(tm.position) < 3) {
        continue;
      }

      // Direct Team Permissions (e.g. Media Team -> Gallery)
      for (const tp of tm.team.permissions) {
        addPerm(tp.permission);
      }

      // Roles assigned to the whole team
      for (const tr of tm.team.roles) {
        const normTeamRole = tr.role.name.trim().toLowerCase();
        if (normTeamRole === "super admin" || normTeamRole === "super_admin") {
          isSuperAdmin = true;
        }
        for (const rp of tr.role.permissions) {
          addPerm(rp.permission);
        }
      }
    }

    // 3. Explicit Team Member Permissions & Active Delegations
    const addGranularRecord = (rec: {
      resource: string;
      canView: boolean;
      canCreate: boolean;
      canUpdate: boolean;
      canDelete: boolean;
      exceptionalActions?: string[];
    }) => {
      if (rec.canView) addPerm({ resource: rec.resource, action: "read", scope: "any" });
      if (rec.canCreate) addPerm({ resource: rec.resource, action: "create", scope: "any" });
      if (rec.canUpdate) addPerm({ resource: rec.resource, action: "update", scope: "any" });
      if (rec.canDelete) addPerm({ resource: rec.resource, action: "delete", scope: "any" });
      if (rec.canView && rec.canCreate && rec.canUpdate && rec.canDelete) {
        addPerm({ resource: rec.resource, action: "manage", scope: "any" });
      }
      for (const exc of rec.exceptionalActions || []) {
        addPerm({ resource: rec.resource, action: exc, scope: "any" });
      }
    };

    for (const mp of memberPerms) {
      addGranularRecord(mp);
    }
    for (const del of delegations) {
      addGranularRecord(del);
    }

    return {
      userId,
      permissions: [...permissionMap.values()],
      isSuperAdmin,
    };
  }
}

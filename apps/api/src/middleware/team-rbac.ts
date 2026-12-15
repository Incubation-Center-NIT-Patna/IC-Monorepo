import { prisma } from "@repo/database";
import { FUNCTIONAL_MODULES, getPositionRank, getPositionRole } from "@repo/rbac";
import { permissionService } from "../rbac";

export { getPositionRank, getPositionRole };

export type CrudAction = "view" | "read" | "create" | "update" | "delete" | string;

export interface CrudFlags {
  canView: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canDelegate?: boolean;
  exceptionalActions?: string[];
}

export const RESOURCE_MODULES = FUNCTIONAL_MODULES;

const PRIVILEGED_SYSTEM_ROLES = new Set(["super admin", "super_admin"]);

export async function hasSystemRole(userId: string, roleNames: string[]): Promise<boolean> {
  const match = await prisma.userRole.findFirst({
    where: {
      userId,
      role: {
        isSystem: true,
        OR: roleNames.map((name) => ({
          name: { equals: name.trim(), mode: "insensitive" as const },
        })),
      },
    },
    select: { roleId: true },
  });
  return Boolean(match);
}

export async function isSystemPrivileged(userId: string): Promise<boolean> {
  return hasSystemRole(userId, Array.from(PRIVILEGED_SYSTEM_ROLES));
}

export async function hasPermission(
  userId: string,
  resource: string,
  action: CrudAction,
): Promise<boolean> {
  const [privileged, auth] = await Promise.all([
    isSystemPrivileged(userId),
    permissionService.getAuthorizationContext(userId),
  ]);
  if (privileged || auth.isSuperAdmin) return true;

  const normalizedAction = action === "view" ? "read" : action;
  const userPermKeys = new Set(auth.permissions.map((p) => p.key));

  return (
    userPermKeys.has(`${resource}:${normalizedAction}:any`) ||
    userPermKeys.has(`${resource}:manage:any`)
  );
}

/**
 * Checks whether a user has a specific CRUD (or exceptional) permission within a given team.
 */
export async function hasTeamPermission(
  userId: string,
  teamId: string,
  resource: string,
  action: CrudAction,
): Promise<boolean> {
  if (await isSystemPrivileged(userId)) return true;

  const membership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
    select: { positionRole: true },
  });
  if (!membership) return false;

  const now = new Date();

  // Only canonical LEAD positionRole automatically inherits full CRUD for resources assigned to their Team
  if (membership.positionRole === "LEAD") {
    const normAction = action === "view" ? "read" : action;
    const teamPerm = await prisma.teamPermission.findFirst({
      where: {
        teamId,
        permission: {
          resource,
          action: { in: ["manage", normAction] },
        },
      },
      select: { permissionId: true },
    });
    if (teamPerm) return true;
  }

  const crudSelect = {
    canView: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    exceptionalActions: true,
  } as const;

  // Check direct TeamMemberPermission & active PermissionDelegation in parallel
  const [direct, delegations] = await Promise.all([
    prisma.teamMemberPermission.findUnique({
      where: { teamId_userId_resource: { teamId, userId, resource } },
      select: { ...crudSelect, expiresAt: true },
    }),
    prisma.permissionDelegation.findMany({
      where: {
        teamId,
        toUserId: userId,
        resource,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: crudSelect,
    }),
  ]);

  if (direct && (!direct.expiresAt || direct.expiresAt > now)) {
    if (matchesCrudFlag(direct, action)) return true;
  }

  return delegations.some((d) => matchesCrudFlag(d, action));
}

/**
 * Checks if user has permission on `resource` + `action` via ANY of their teams.
 */
export async function hasAnyTeamPermission(
  userId: string,
  resource: string,
  action: CrudAction,
): Promise<boolean> {
  if (await isSystemPrivileged(userId)) return true;

  const memberships = await prisma.teamMember.findMany({
    where: { userId },
    select: { teamId: true },
  });

  if (memberships.length === 0) return false;
  const results = await Promise.all(
    memberships.map((m) => hasTeamPermission(userId, m.teamId, resource, action)),
  );
  return results.some(Boolean);
}

/**
 * Returns the team IDs where `userId` holds `resource` + `action` via team
 * leadership, direct TeamMemberPermission, or active PermissionDelegation.
 * Returns `null` if `userId` is system-privileged (unrestricted).
 */
export async function getTeamIdsWithPermission(
  userId: string,
  resource: string,
  action: CrudAction,
): Promise<string[] | null> {
  if (await isSystemPrivileged(userId)) return null;

  const memberships = await prisma.teamMember.findMany({
    where: { userId },
    select: { teamId: true },
  });

  if (memberships.length === 0) return [];
  const checks = await Promise.all(
    memberships.map(async (m) => ({
      teamId: m.teamId,
      allowed: await hasTeamPermission(userId, m.teamId, resource, action),
    })),
  );
  return checks.filter((c) => c.allowed).map((c) => c.teamId);
}

function matchesCrudFlag(
  record: {
    canView: boolean;
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    exceptionalActions?: string[];
  },
  action: CrudAction,
): boolean {
  const norm = action.toLowerCase();
  if (norm === "view" || norm === "read") return record.canView;
  if (norm === "create") return record.canCreate;
  if (norm === "update") return record.canUpdate;
  if (norm === "delete") return record.canDelete;
  return Array.isArray(record.exceptionalActions) && record.exceptionalActions.includes(norm);
}

/**
 * Checks if `actorId` can manage `targetUserId` (membership / position) in `teamId`.
 */
export async function canManageTeamMember(
  actorId: string,
  targetUserId: string,
  teamId: string,
): Promise<{ allowed: boolean; reason?: string }> {
  if (await isSystemPrivileged(actorId)) {
    return { allowed: true };
  }

  if (await isSystemPrivileged(targetUserId)) {
    return { allowed: false, reason: "Cannot modify Super Admin or Developer privileges." };
  }

  const actorMembership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: actorId } },
  });
  if (!actorMembership) {
    return { allowed: false, reason: "You are not a member of this team." };
  }

  const actorRank = getPositionRank(actorMembership.position);
  if (actorRank < 2) {
    return { allowed: false, reason: "Only Leads or authorized Co-Leads can manage team members." };
  }

  const targetMembership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: targetUserId } },
  });
  const targetRank = targetMembership ? getPositionRank(targetMembership.position) : 1;

  // Co-Lead cannot modify Lead or another Co-Lead
  if (actorRank === 2 && targetRank >= 2) {
    return { allowed: false, reason: "Co-Leads cannot modify Lead or Co-Lead members." };
  }

  // Co-Lead needs explicit delegation authority on at least one resource to manage members
  if (actorRank === 2) {
    const now = new Date();
    const hasDelegationAuth = await prisma.teamMemberPermission.findFirst({
      where: {
        teamId,
        userId: actorId,
        canDelegate: true,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    });
    const hasActiveDelegation = await prisma.permissionDelegation.findFirst({
      where: {
        teamId,
        toUserId: actorId,
        canDelegate: true,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    });
    if (!hasDelegationAuth && !hasActiveDelegation) {
      return {
        allowed: false,
        reason: "Co-Lead requires explicit delegation authority from Lead to manage members.",
      };
    }
  }

  return { allowed: true };
}

/**
 * Checks whether `actorId` can assign or delegate `requested` CRUD operations
 * for `resource` to `targetUserId` within `teamId`.
 * Enforces all 10 mandatory security rules.
 */
export async function canDelegatePermission(
  actorId: string,
  teamId: string,
  _resource: string,
  _requested: CrudFlags,
  targetUserId: string,
): Promise<{ allowed: boolean; reason?: string }> {
  if (!(await isSystemPrivileged(actorId))) {
    return {
      allowed: false,
      reason: "Forbidden: Only Super Admin can assign or delegate team permissions.",
    };
  }

  const targetMembership = await prisma.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: targetUserId } },
    select: { userId: true },
  });
  if (!targetMembership) {
    return { allowed: false, reason: "Target user is not a member of this team." };
  }

  return { allowed: true };
}

/**
 * Checks whether `actorId` can revoke permissions from `targetUserId` in `teamId`.
 * Restricted exclusively to Super Admin.
 */
export async function canRevokePermission(
  actorId: string,
  _teamId: string,
  _targetUserId: string,
): Promise<{ allowed: boolean; reason?: string }> {
  if (!(await isSystemPrivileged(actorId))) {
    return {
      allowed: false,
      reason: "Forbidden: Only Super Admin can revoke team permissions.",
    };
  }

  return { allowed: true };
}

/**
 * Computes effective per-resource CRUD permissions for a user in a team,
 * clearly identifying the source of each permission:
 * - "System Role"
 * - "Team Position"
 * - "Direct Assignment"
 * - "Delegation"
 */
export async function getEffectiveMemberPermissions(userId: string, teamId: string) {
  const now = new Date();
  const [privileged, membership, teamPerms, directPerms, delegations] = await Promise.all([
    isSystemPrivileged(userId),
    prisma.teamMember.findUnique({ where: { teamId_userId: { teamId, userId } } }),
    prisma.teamPermission.findMany({
      where: { teamId },
      include: { permission: true },
    }),
    prisma.teamMemberPermission.findMany({
      where: {
        teamId,
        userId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    }),
    prisma.permissionDelegation.findMany({
      where: {
        teamId,
        toUserId: userId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      include: {
        fromUser: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  const isLead = membership?.positionRole === "LEAD";

  return RESOURCE_MODULES.map((mod) => {
    const direct = directPerms.find((p) => p.resource === mod.id);
    const activeDelegations = delegations.filter((d) => d.resource === mod.id);
    const teamHasModule =
      isLead && teamPerms.some((tp) => tp.permission.resource === mod.id);

    const canView =
      privileged ||
      teamHasModule ||
      Boolean(direct?.canView) ||
      activeDelegations.some((d) => d.canView);
    const canCreate =
      privileged ||
      teamHasModule ||
      Boolean(direct?.canCreate) ||
      activeDelegations.some((d) => d.canCreate);
    const canUpdate =
      privileged ||
      teamHasModule ||
      Boolean(direct?.canUpdate) ||
      activeDelegations.some((d) => d.canUpdate);
    const canDelete =
      privileged ||
      teamHasModule ||
      Boolean(direct?.canDelete) ||
      activeDelegations.some((d) => d.canDelete);
    const canDelegate = privileged;

    const exceptionalSet = new Set<string>(direct?.exceptionalActions || []);
    for (const d of activeDelegations) {
      (d.exceptionalActions || []).forEach((a) => exceptionalSet.add(a));
    }

    const sources: string[] = [];
    if (privileged) sources.push("System Role");
    if (teamHasModule) sources.push("Team Position");
    if (direct && (direct.canView || direct.canCreate || direct.canUpdate || direct.canDelete || direct.canDelegate)) {
      sources.push(direct.source === "DELEGATION" ? "Delegation" : "Direct Assignment");
    }
    if (activeDelegations.length > 0 && !sources.includes("Delegation")) {
      sources.push("Delegation");
    }

    return {
      resource: mod.id,
      label: mod.label,
      availableExceptional: mod.exceptional,
      canView,
      canCreate,
      canUpdate,
      canDelete,
      canDelegate,
      exceptionalActions: Array.from(exceptionalSet),
      expiresAt: direct?.expiresAt || activeDelegations[0]?.expiresAt || null,
      sources,
      delegatedBy: activeDelegations[0]?.fromUser || null,
    };
  });
}

export type ActivityLogScope = "all" | "lead" | "co_lead" | "own";

export interface TeamActivityFilter {
  teamId: string;
  userIds: string[];
}

/**
 * Computes the strict team-isolated activity log visibility scope for a user:
 * - Super Admin: "all" (everyone's logs)
 * - Lead (rank >= 3 in team T): own logs + logs in team T by Co-Leads and Members of team T
 * - Co-Lead (rank === 2 in team T): own logs + logs in team T by Members (rank 1) of team T
 * - Member (rank === 1 or no team): own activity only
 */
export async function getVisibleActivityLogScope(
  userId: string,
  teamIdFilter?: string,
): Promise<{
  scope: ActivityLogScope;
  allowedUserIds: string[] | null;
  teamFilters: TeamActivityFilter[];
}> {
  if (await isSystemPrivileged(userId)) {
    return { scope: "all", allowedUserIds: null, teamFilters: [] };
  }

  const memberships = await prisma.teamMember.findMany({
    where: teamIdFilter ? { userId, teamId: teamIdFilter } : { userId },
    select: { teamId: true, positionRole: true },
  });

  const allowedUserIds = new Set<string>([userId]);
  let highestRank = 1;

  const roleToRank = (role: "LEAD" | "CO_LEAD" | "MEMBER") =>
    role === "LEAD" ? 3 : role === "CO_LEAD" ? 2 : 1;

  const leadershipTeams = memberships
    .map((m) => ({ teamId: m.teamId, rank: roleToRank(m.positionRole) }))
    .filter((m) => {
      if (m.rank > highestRank) highestRank = m.rank;
      return m.rank >= 2;
    });

  const teamFilters: TeamActivityFilter[] = [];

  if (leadershipTeams.length > 0) {
    const allMembers = await prisma.teamMember.findMany({
      where: { teamId: { in: leadershipTeams.map((t) => t.teamId) } },
      select: { teamId: true, userId: true, positionRole: true },
    });

    for (const actorTeam of leadershipTeams) {
      const maxVisibleRank = actorTeam.rank >= 3 ? 2 : 1;
      const visibleInTeam = new Set<string>([userId]);
      for (const member of allMembers) {
        if (
          member.teamId === actorTeam.teamId &&
          roleToRank(member.positionRole) <= maxVisibleRank
        ) {
          visibleInTeam.add(member.userId);
          allowedUserIds.add(member.userId);
        }
      }
      teamFilters.push({
        teamId: actorTeam.teamId,
        userIds: Array.from(visibleInTeam),
      });
    }
  }

  const scope: ActivityLogScope =
    highestRank >= 3 ? "lead" : highestRank === 2 ? "co_lead" : "own";

  return {
    scope,
    allowedUserIds: Array.from(allowedUserIds),
    teamFilters,
  };
}

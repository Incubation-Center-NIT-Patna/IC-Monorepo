/**
 * One-off migration script to remove UserRole rows that were created solely
 * by the legacy `syncTeamRolesToLeadership` helper.
 *
 * Usage:
 *   pnpm --filter @repo/database exec tsx prisma/scripts/cleanup-synced-team-roles.ts
 *   pnpm --filter @repo/database exec tsx prisma/scripts/cleanup-synced-team-roles.ts --apply
 */
import { prisma } from "../../src/client";
import { getPositionRank } from "@repo/rbac";

const PROTECTED_SYSTEM_ROLES = new Set(["Super Admin", "Developer", "Member"]);

async function main() {
  const apply = process.argv.includes("--apply");

  const memberships = await prisma.teamMember.findMany({
    select: {
      userId: true,
      position: true,
      teamId: true,
      team: {
        select: {
          name: true,
          roles: {
            select: {
              roleId: true,
              role: { select: { id: true, name: true, isSystem: true } },
            },
          },
        },
      },
    },
  });

  const candidatePairs: Array<{ userId: string; roleId: string; teamName: string; roleName: string }> = [];

  for (const membership of memberships) {
    if (getPositionRank(membership.position) < 2) continue;

    for (const tr of membership.team.roles) {
      if (PROTECTED_SYSTEM_ROLES.has(tr.role.name)) continue;

      const existingUserRole = await prisma.userRole.findUnique({
        where: {
          userId_roleId: {
            userId: membership.userId,
            roleId: tr.roleId,
          },
        },
      });

      if (existingUserRole) {
        candidatePairs.push({
          userId: membership.userId,
          roleId: tr.roleId,
          teamName: membership.team.name,
          roleName: tr.role.name,
        });
      }
    }
  }

  console.log(`Found ${candidatePairs.length} synced UserRole row(s).`);
  for (const pair of candidatePairs) {
    console.log(`  - user=${pair.userId} role="${pair.roleName}" (${pair.roleId}) via team "${pair.teamName}"`);
  }

  if (!apply) {
    console.log("Dry run complete. Re-run with --apply to delete these rows.");
    return;
  }

  if (candidatePairs.length === 0) {
    console.log("Nothing to delete.");
    return;
  }

  await prisma.$transaction(
    candidatePairs.map((pair) =>
      prisma.userRole.delete({
        where: {
          userId_roleId: {
            userId: pair.userId,
            roleId: pair.roleId,
          },
        },
      }),
    ),
  );

  console.log(`Deleted ${candidatePairs.length} synced UserRole row(s).`);
}

main()
  .catch((err) => {
    console.error("Cleanup failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

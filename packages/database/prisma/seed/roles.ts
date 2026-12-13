import type { PrismaClient } from "../../generated/prisma/client";

import { AllPermissions, SystemRoles } from "@repo/rbac";

export async function seedRoles(prisma: PrismaClient): Promise<void> {
  console.log("\n Seeding system roles...");

  for (const roleDefinition of SystemRoles) {
    // Upsert role
    const role = await prisma.role.upsert({
      where: {
        name: roleDefinition.name,
      },

      create: {
        name: roleDefinition.name,
        description: roleDefinition.description,
        isSystem: roleDefinition.isSystem,
      },

      update: {
        description: roleDefinition.description,
        isSystem: roleDefinition.isSystem,
      },
    });

    // Remove existing mappings
    await prisma.rolePermission.deleteMany({
      where: {
        roleId: role.id,
      },
    });

    const permissions = roleDefinition.isSuperAdmin
      ? AllPermissions
      : roleDefinition.permissions;

    for (const permission of permissions) {
      const dbPermission = await prisma.permission.findUnique({
        where: {
          resource_action_scope: {
            resource: permission.resource,
            action: permission.action,
            scope: permission.scope,
          },
        },
      });

      if (!dbPermission) {
        throw new Error(
          `Permission not found: ${permission.resource}:${permission.action}:${permission.scope}`,
        );
      }

      await prisma.rolePermission.create({
        data: {
          roleId: role.id,
          permissionId: dbPermission.id,
        },
      });
    }

    console.log(`   ✓ ${role.name}`);
  }

  // Reassign any users holding the deprecated "Admin" system role to "Member" before deleting it
  const deprecatedAdminRole = await prisma.role.findFirst({
    where: { name: "Admin", isSystem: true },
    select: { id: true },
  });
  if (deprecatedAdminRole) {
    const memberRole = await prisma.role.findUnique({
      where: { name: "Member" },
      select: { id: true },
    });
    const affectedUsers = await prisma.userRole.findMany({
      where: { roleId: deprecatedAdminRole.id },
      select: { userId: true },
    });
    if (memberRole && affectedUsers.length > 0) {
      await prisma.userRole.createMany({
        data: affectedUsers.map((u) => ({ userId: u.userId, roleId: memberRole.id })),
        skipDuplicates: true,
      });
      console.log(
        `   ↪ Reassigned ${affectedUsers.length} user(s) from deprecated "Admin" role to "Member".`,
      );
    }
    await prisma.role.delete({ where: { id: deprecatedAdminRole.id } });
    console.log(`   ✓ Removed deprecated "Admin" system role.`);
  }

  console.log("✅ System roles seeded.");
}

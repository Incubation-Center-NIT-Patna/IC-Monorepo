import type { PrismaClient } from "../../generated/prisma/client";

export async function seedSuperAdmin(prisma: PrismaClient): Promise<void> {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim();
  const name = process.env.SUPER_ADMIN_NAME?.trim() || "Super Admin";

  if (!email) {
    console.log("\n👑 Skipping Super Admin seed (SUPER_ADMIN_EMAIL is not set).");
    return;
  }

  console.log("\n👑 Seeding Super Admin user (Passwordless Google OAuth)...");

  const superAdminRole = await prisma.role.findUnique({ where: { name: "Super Admin" } });
  if (!superAdminRole) {
    throw new Error(
      "System role 'Super Admin' not found - run roles seed step first.",
    );
  }

  console.log(`   Email : ${email} (Super Admin)`);
  let user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        id: crypto.randomUUID(),
        email,
        name,
        emailVerified: true,
        userType: "ADMIN_USER",
      },
    });
    console.log("   ✓ Created passwordless Super Admin user");
  } else {
    console.log("   ✓ Already exists");
  }

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: superAdminRole.id } },
    create: { userId: user.id, roleId: superAdminRole.id },
    update: {},
  });

  console.log("✅ Super Admin user ready (Passwordless OAuth)\n");
}

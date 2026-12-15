import { prisma } from "../../src/index";
async function main() {
  const user = await prisma.user.findFirst();

  if (!user) {
    throw new Error("No users found.");
  }

  const superAdminRole = await prisma.role.findUnique({
    where: {
      name: "Super Admin",
    },
  });

  if (!superAdminRole) {
    throw new Error("Super Admin role not found.");
  }

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: user.id,
        roleId: superAdminRole.id,
      },
    },

    create: {
      userId: user.id,
      roleId: superAdminRole.id,
    },

    update: {},
  });

  console.log("✅ Super Admin role assigned.");
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });

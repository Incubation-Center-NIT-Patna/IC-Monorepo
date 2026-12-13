import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { SettingsPermissions } from "@repo/rbac";
import { prisma } from "@repo/database";
import { requireAdminPortalAuth } from "../../middleware/auth";
import { authorize } from "../../middleware/rbac";
import { logActivity } from "../../middleware/activity-logger";

const settingKeyParamsSchema = z.object({
  key: z.string().min(1).max(100).regex(/^[a-zA-Z0-9_.-]+$/),
});

const putSettingBodySchema = z.object({
  value: z.unknown().refine((v) => v !== undefined, "Setting value is required"),
  category: z.string().min(1).max(60).trim().default("general"),
});

export const systemSettingsRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAdminPortalAuth);

  // 1. GET /api/settings/:key
  app.get(
    "/:key",
    {
      preHandler: [authorize({ permission: SettingsPermissions.READ_ANY })],
    },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const setting = await prisma.systemSetting.findUnique({
        where: { key },
      });

      if (!setting) {
        return reply.status(404).send({ error: `Setting ${key} not found` });
      }

      return reply.send({ key: setting.key, value: setting.value });
    },
  );

  // 2. PUT /api/settings/:key
  app.put(
    "/:key",
    {
      preHandler: [authorize({ permission: SettingsPermissions.UPDATE_ANY })],
    },
    async (request, reply) => {
      const parsedParams = settingKeyParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return reply.status(400).send({ error: parsedParams.error.flatten() });
      }
      const parsedBody = putSettingBodySchema.safeParse(request.body);
      if (!parsedBody.success) {
        return reply.status(400).send({ error: parsedBody.error.flatten() });
      }
      const { key } = parsedParams.data;
      const { value, category } = parsedBody.data;

      const updated = await prisma.systemSetting.upsert({
        where: { key },
        update: { value: value as any, category },
        create: { key, value: value as any, category },
      });

      await logActivity(request, {
        action: `Updated configuration settings: ${key.replace(/_/g, " ")}`,
        category: "Settings",
        type: "settings-updated",
        status: "Approved",
        details: { key, category },
      });

      return reply.send({ success: true, setting: updated });
    },
  );

  // 3. PUT /api/settings - Batch update settings in a single transaction & single activity log
  app.put(
    "/",
    {
      preHandler: [authorize({ permission: SettingsPermissions.UPDATE_ANY })],
    },
    async (request, reply) => {
      const user = (request as any).user;
      const { settings } = (request.body || {}) as {
        settings?: Record<string, { value: any; category?: string }>;
      };

      if (!settings || typeof settings !== "object" || Object.keys(settings).length === 0) {
        return reply.status(400).send({ error: "Settings map is required" });
      }

      const entries = Object.entries(settings).filter(([, item]) => item?.value !== undefined);
      if (entries.length === 0) {
        return reply.status(400).send({ error: "At least one valid setting value is required" });
      }

      const updated = await prisma.$transaction(
        entries.map(([key, item]) =>
          prisma.systemSetting.upsert({
            where: { key },
            update: { value: item.value, category: item.category || "general" },
            create: { key, value: item.value, category: item.category || "general" },
          }),
        ),
      );

      (request as any).activityLogged = true;
      await prisma.systemActivityLog.create({
        data: {
          userId: user.id,
          userName: user.name || user.email || "Administrator",
          userRole: user.role || "Admin",
          action: "Updated induction evaluation parameters & settings",
          category: "Settings",
          type: "settings-updated",
          status: "Approved",
        },
      });

      return reply.send({ success: true, settings: updated });
    },
  );

  // 4. GET /api/settings
  app.get(
    "/",
    {
      preHandler: [authorize({ permission: SettingsPermissions.READ_ANY })],
    },
    async (_request, reply) => {
      const settings = await prisma.systemSetting.findMany();
      const settingsMap: Record<string, any> = {};
      for (const s of settings) {
        settingsMap[s.key] = s.value;
      }
      return reply.send({ settings: settingsMap });
    },
  );
};


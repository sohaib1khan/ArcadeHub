import { testEmailRequestSchema, updateAdminSettingsSchema } from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import type { AppConfig } from "../config.js";
import { sendEmail } from "../email/send.js";
import { testEmailTemplate } from "../email/templates.js";
import { requireAdmin, requireCsrf } from "../session.js";
import { getAdminSettings, getSiteName, updateAdminSettings } from "../settings.js";
import { parseBody } from "../validate.js";

export const adminSettingsRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.get("/api/admin/settings", async (request) => {
    requireAdmin(request);
    return getAdminSettings();
  });

  app.patch("/api/admin/settings", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const body = parseBody(updateAdminSettingsSchema, request.body);
    const settings = await updateAdminSettings(body);

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.settings_update",
      target: "settings",
      meta: {
        fields: Object.keys(body).filter((key) => key !== "resendApiKey"),
        resendApiKeyReplaced: Boolean(body.resendApiKey),
      },
    });

    return settings;
  });

  app.post(
    "/api/admin/settings/test-email",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request) => {
      const auth = requireAdmin(request);
      requireCsrf(request);
      const body = parseBody(testEmailRequestSchema, request.body);
      const siteName = await getSiteName();
      await sendEmail(config, {
        to: body.to,
        content: testEmailTemplate({ siteName }),
      });
      await writeAuditLog({
        actorId: auth.user.id,
        action: "admin.test_email",
        target: body.to,
      });
      return { ok: true };
    },
  );
};

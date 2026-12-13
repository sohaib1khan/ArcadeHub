import {
  settingKeys,
  setupRequestSchema,
  setupStatusSchema,
  type SetupStatus,
} from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { hashPassword } from "../password.js";
import { getPrisma } from "../prisma.js";
import { createSession, sessionPayload } from "../session.js";
import { getSiteName, isSetupComplete, setSetting } from "../settings.js";
import { avatarUrlForBuiltin } from "../users.js";
import { parseBody } from "../validate.js";

export const setupRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.get("/api/setup/status", async (): Promise<SetupStatus> => {
    const complete = await isSetupComplete();
    return setupStatusSchema.parse({
      setupComplete: complete,
      siteName: await getSiteName(),
    });
  });

  app.post(
    "/api/setup",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "1 hour",
        },
      },
    },
    async (request, reply) => {
      if (await isSetupComplete()) {
        throw new HttpError(404, "setup_locked", "Setup is finished and locked.");
      }

      const userCount = await getPrisma().user.count();
      if (userCount > 0) {
        // Safety net if the setupComplete flag was lost but users exist.
        await setSetting(settingKeys.setupComplete, "true");
        throw new HttpError(404, "setup_locked", "Setup is finished and locked.");
      }

      const body = parseBody(setupRequestSchema, request.body);
      const passwordHash = await hashPassword(body.password);

      const user = await getPrisma().$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: body.email,
            displayName: body.displayName,
            passwordHash,
            role: "admin",
            status: "active",
            avatarUrl: avatarUrlForBuiltin("orb-cyan"),
            lastSeenAt: new Date(),
            prefs: { create: {} },
          },
          include: { prefs: true },
        });

        await tx.setting.createMany({
          data: [
            { key: settingKeys.setupComplete, value: "true", isSecret: false },
            { key: settingKeys.siteName, value: body.siteName, isSecret: false },
            { key: settingKeys.publicUrl, value: body.publicUrl, isSecret: false },
            { key: settingKeys.gameFilesOrigin, value: body.gameFilesOrigin, isSecret: false },
            { key: settingKeys.signupMode, value: "open_with_approval", isSecret: false },
          ],
        });

        return created;
      });

      await writeAuditLog({
        actorId: user.id,
        action: "setup.complete",
        target: "site",
        meta: {
          siteName: body.siteName,
          // Never store the password or a full secret here.
        },
      });

      const { csrfToken } = await createSession(config, reply, user, request);
      return sessionPayload({ sessionId: "", csrfToken, user });
    },
  );
};

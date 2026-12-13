import { loginRequestSchema } from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { verifyPassword } from "../password.js";
import {
  createSession,
  destroySession,
  requireAuth,
  requireCsrf,
  sessionPayload,
} from "../session.js";
import { isSetupComplete } from "../settings.js";
import { findUserByEmail, touchLastSeen } from "../users.js";
import { parseBody } from "../validate.js";

export const authRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.post(
    "/api/auth/login",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request, reply) => {
      if (!(await isSetupComplete())) {
        throw new HttpError(503, "setup_required", "Finish the setup wizard first.");
      }

      const body = parseBody(loginRequestSchema, request.body);
      const user = await findUserByEmail(body.email);

      // Same message for missing user and bad password, so login cannot be used to probe emails.
      const invalid = new HttpError(401, "invalid_credentials", "Email or password is wrong.");
      if (!user) {
        throw invalid;
      }

      const ok = await verifyPassword(user.passwordHash, body.password);
      if (!ok) {
        throw invalid;
      }

      if (user.status === "disabled") {
        throw new HttpError(403, "disabled", "This account is disabled.");
      }
      if (user.status === "denied") {
        throw new HttpError(403, "denied", "This account was denied.");
      }
      if (user.status === "unverified" || user.status === "pending_approval") {
        throw new HttpError(
          403,
          "pending",
          "This account is not approved yet. Email verification and approval come in a later phase for self sign-up; ask an admin to create your account for now.",
        );
      }

      await touchLastSeen(user.id);
      const { csrfToken } = await createSession(config, reply, user, request);
      await writeAuditLog({
        actorId: user.id,
        action: "auth.login",
        target: user.id,
      });

      return sessionPayload({ sessionId: "", csrfToken, user });
    },
  );

  app.post("/api/auth/logout", async (request, reply) => {
    if (request.auth) {
      requireCsrf(request);
      await writeAuditLog({
        actorId: request.auth.user.id,
        action: "auth.logout",
        target: request.auth.user.id,
      });
    }
    await destroySession(config, request, reply);
    return { ok: true };
  });

  app.get("/api/auth/me", async (request) => {
    const auth = requireAuth(request);
    return sessionPayload(auth);
  });
};

import {
  forgotPasswordRequestSchema,
  publicAuthOptionsSchema,
  resetPasswordRequestSchema,
  signupRequestSchema,
  verifyEmailRequestSchema,
} from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import type { AppConfig } from "../config.js";
import { issueEmailToken, consumeEmailToken } from "../email-tokens.js";
import { sendEmail } from "../email/send.js";
import {
  passwordChangedTemplate,
  passwordResetTemplate,
  verifyEmailTemplate,
  adminPendingUserTemplate,
} from "../email/templates.js";
import { HttpError } from "../errors.js";
import { hashPassword } from "../password.js";
import { getPrisma } from "../prisma.js";
import { destroyAllSessionsForUser } from "../session.js";
import { getPublicAuthOptions, getPublicUrl, getSiteName, isEmailConfigured } from "../settings.js";
import { avatarUrlForBuiltin, findUserByEmail, findUserById } from "../users.js";
import { parseBody } from "../validate.js";

export const signupRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.get("/api/auth/options", async () => {
    return publicAuthOptionsSchema.parse(await getPublicAuthOptions());
  });

  app.post(
    "/api/auth/signup",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "1 hour",
        },
      },
    },
    async (request) => {
      const options = await getPublicAuthOptions();
      if (!options.signupOpen) {
        throw new HttpError(
          403,
          "signup_closed",
          options.emailConfigured
            ? "Sign-up is closed."
            : "Sign-up is closed until email is configured in Admin → Settings.",
        );
      }

      const body = parseBody(signupRequestSchema, request.body);

      if (options.signupMode === "invite_only") {
        if (!body.inviteCode) {
          throw new HttpError(400, "invite_required", "An invite code is required.");
        }
      }

      if (options.signupMode === "invite_only" && !body.inviteCode) {
        throw new HttpError(400, "invite_required", "An invite code is required.");
      }
      if (body.inviteCode) {
        await assertInviteUsable(body.inviteCode);
      }

      const existing = await findUserByEmail(body.email);
      if (existing) {
        throw new HttpError(409, "email_taken", "That email is already in use.");
      }

      const passwordHash = await hashPassword(body.password);
      const user = await getPrisma()
        .$transaction(async (tx) => {
          if (body.inviteCode) {
            const invite = await tx.inviteCode.findUnique({ where: { code: body.inviteCode } });
            if (!invite || invite.uses >= invite.maxUses) {
              throw new Error("INVITE_INVALID");
            }
            if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) {
              throw new Error("INVITE_INVALID");
            }
            await tx.inviteCode.update({
              where: { id: invite.id },
              data: { uses: { increment: 1 } },
            });
          }

          return tx.user.create({
            data: {
              email: body.email,
              displayName: body.displayName,
              passwordHash,
              role: "player",
              status: "unverified",
              avatarUrl: avatarUrlForBuiltin("orb-magenta"),
              prefs: { create: {} },
            },
            include: { prefs: true },
          });
        })
        .catch((error: unknown) => {
          if (error instanceof Error && error.message === "INVITE_INVALID") {
            throw new HttpError(400, "invite_invalid", "This invite code is not valid.");
          }
          throw error;
        });

      const { rawToken } = await issueEmailToken(user.id, "verify");
      const siteName = await getSiteName();
      const publicUrl = await getPublicUrl();
      const verifyUrl = `${publicUrl.replace(/\/$/, "")}/verify-email?token=${encodeURIComponent(rawToken)}`;

      await sendEmail(config, {
        to: user.email,
        content: verifyEmailTemplate({
          siteName,
          displayName: user.displayName,
          verifyUrl,
        }),
      });

      await writeAuditLog({
        actorId: user.id,
        action: "auth.signup",
        target: user.id,
      });

      return {
        ok: true,
        message: "Check your email for a verification link.",
      };
    },
  );

  app.post(
    "/api/auth/verify-email",
    {
      config: {
        rateLimit: {
          max: 20,
          timeWindow: "1 hour",
        },
      },
    },
    async (request) => {
      const body = parseBody(verifyEmailRequestSchema, request.body);
      const userId = await consumeEmailToken(body.token, "verify");
      const user = await findUserById(userId);
      if (!user) {
        throw new HttpError(400, "invalid_token", "This link is invalid or has expired.");
      }
      if (user.status !== "unverified") {
        return { ok: true, status: user.status };
      }

      const updated = await getPrisma().user.update({
        where: { id: user.id },
        data: { status: "pending_approval" },
        include: { prefs: true },
      });

      const siteName = await getSiteName();
      const publicUrl = await getPublicUrl();
      const admins = await getPrisma().user.findMany({
        where: { role: "admin", status: "active" },
      });
      for (const admin of admins) {
        await sendEmail(config, {
          to: admin.email,
          content: adminPendingUserTemplate({
            siteName,
            displayName: updated.displayName,
            email: updated.email,
            adminUsersUrl: `${publicUrl.replace(/\/$/, "")}/admin/users`,
          }),
        }).catch(() => undefined);
      }

      await writeAuditLog({
        actorId: updated.id,
        action: "auth.verify_email",
        target: updated.id,
      });

      return { ok: true, status: updated.status };
    },
  );

  app.post(
    "/api/auth/forgot-password",
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request) => {
      if (!(await isEmailConfigured())) {
        throw new HttpError(
          503,
          "email_not_configured",
          "Password reset is unavailable until email is configured.",
        );
      }
      const body = parseBody(forgotPasswordRequestSchema, request.body);
      const user = await findUserByEmail(body.email);

      // Always return the same message so this endpoint cannot probe emails.
      const generic = {
        ok: true,
        message: "If that email is registered, a reset link is on the way.",
      };
      if (!user || user.status === "disabled" || user.status === "denied") {
        return generic;
      }

      const { rawToken } = await issueEmailToken(user.id, "reset");
      const siteName = await getSiteName();
      const publicUrl = await getPublicUrl();
      const resetUrl = `${publicUrl.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;
      await sendEmail(config, {
        to: user.email,
        content: passwordResetTemplate({
          siteName,
          displayName: user.displayName,
          resetUrl,
        }),
      });
      await writeAuditLog({
        actorId: user.id,
        action: "auth.forgot_password",
        target: user.id,
      });
      return generic;
    },
  );

  app.post(
    "/api/auth/reset-password",
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "15 minutes",
        },
      },
    },
    async (request) => {
      const body = parseBody(resetPasswordRequestSchema, request.body);
      const userId = await consumeEmailToken(body.token, "reset");
      const user = await findUserById(userId);
      if (!user) {
        throw new HttpError(400, "invalid_token", "This link is invalid or has expired.");
      }

      const passwordHash = await hashPassword(body.newPassword);
      await getPrisma().user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      await destroyAllSessionsForUser(user.id);

      if (await isEmailConfigured()) {
        const siteName = await getSiteName();
        await sendEmail(config, {
          to: user.email,
          content: passwordChangedTemplate({
            siteName,
            displayName: user.displayName,
          }),
        }).catch(() => undefined);
      }

      await writeAuditLog({
        actorId: user.id,
        action: "auth.reset_password",
        target: user.id,
      });

      return { ok: true, message: "Password updated. You can sign in now." };
    },
  );
};

async function assertInviteUsable(code: string): Promise<void> {
  const invite = await getPrisma().inviteCode.findUnique({ where: { code } });
  if (!invite || invite.uses >= invite.maxUses) {
    throw new HttpError(400, "invite_invalid", "This invite code is not valid.");
  }
  if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(400, "invite_invalid", "This invite code has expired.");
  }
}

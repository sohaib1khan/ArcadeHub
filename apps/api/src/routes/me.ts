import {
  changePasswordRequestSchema,
  updatePrefsRequestSchema,
  updateProfileRequestSchema,
} from "@arcadehub/shared";
import { createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import type { AppConfig } from "../config.js";
import { sendEmail } from "../email/send.js";
import { passwordChangedTemplate } from "../email/templates.js";
import { HttpError } from "../errors.js";
import { hashPassword, verifyPassword } from "../password.js";
import { getPrisma } from "../prisma.js";
import {
  createSession,
  destroyAllSessionsForUser,
  requireActiveUser,
  requireCsrf,
  sessionPayload,
} from "../session.js";
import { getSiteName, isEmailConfigured } from "../settings.js";
import { avatarUrlForBuiltin, findUserById, toPublicUser } from "../users.js";
import { parseBody } from "../validate.js";

const AVATAR_MAX_BYTES = 1024 * 1024;
const AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export const meRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.patch("/api/me", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const body = parseBody(updateProfileRequestSchema, request.body);

    const data: { displayName?: string; avatarUrl?: string } = {};
    if (body.displayName) {
      data.displayName = body.displayName;
    }
    if (body.avatarBuiltin) {
      data.avatarUrl = avatarUrlForBuiltin(body.avatarBuiltin);
    }

    const updated = await getPrisma().user.update({
      where: { id: auth.user.id },
      data,
      include: { prefs: true },
    });

    await writeAuditLog({
      actorId: auth.user.id,
      action: "profile.update",
      target: auth.user.id,
      meta: { fields: Object.keys(data) },
    });

    return sessionPayload({
      sessionId: auth.sessionId,
      csrfToken: auth.csrfToken,
      user: updated,
    });
  });

  app.post("/api/me/password", async (request, reply) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const body = parseBody(changePasswordRequestSchema, request.body);

    const ok = await verifyPassword(auth.user.passwordHash, body.currentPassword);
    if (!ok) {
      throw new HttpError(400, "bad_password", "Current password is wrong.");
    }

    const passwordHash = await hashPassword(body.newPassword);
    await getPrisma().user.update({
      where: { id: auth.user.id },
      data: { passwordHash },
    });

    // Kill other sessions so a stolen cookie cannot keep working after a password change.
    await destroyAllSessionsForUser(auth.user.id);
    const freshUser = await findUserById(auth.user.id);
    if (!freshUser) {
      throw new HttpError(500, "user_missing", "Account vanished during password change.");
    }
    const { csrfToken } = await createSession(config, reply, freshUser, request);

    if (await isEmailConfigured()) {
      const siteName = await getSiteName();
      await sendEmail(config, {
        to: freshUser.email,
        content: passwordChangedTemplate({
          siteName,
          displayName: freshUser.displayName,
        }),
      }).catch(() => undefined);
    }

    await writeAuditLog({
      actorId: auth.user.id,
      action: "profile.password_change",
      target: auth.user.id,
    });

    return sessionPayload({ sessionId: "", csrfToken, user: freshUser });
  });

  app.patch("/api/me/prefs", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const body = parseBody(updatePrefsRequestSchema, request.body);

    const prefs = await getPrisma().userPrefs.upsert({
      where: { userId: auth.user.id },
      create: {
        userId: auth.user.id,
        ...body,
      },
      update: body,
    });

    const user = await findUserById(auth.user.id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }

    await writeAuditLog({
      actorId: auth.user.id,
      action: "profile.prefs_update",
      target: auth.user.id,
      meta: { fields: Object.keys(body) },
    });

    // Prefs row is already on user from findUserById; refresh the relation value for typing.
    user.prefs = prefs;

    return {
      user: toPublicUser(user),
      csrfToken: auth.csrfToken,
    };
  });

  app.post("/api/me/avatar", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);

    const file = await request.file();
    if (!file) {
      throw new HttpError(400, "missing_file", "Choose an image to upload.");
    }
    if (!AVATAR_TYPES.has(file.mimetype)) {
      throw new HttpError(400, "bad_type", "Avatar must be PNG, JPEG, WebP, or GIF.");
    }

    const extension = extensionForMime(file.mimetype);
    const dir = path.join(config.dataDir, "avatars");
    await mkdir(dir, { recursive: true });
    const filename = `${auth.user.id}.${extension}`;
    const absolute = path.join(dir, filename);

    let size = 0;
    file.file.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > AVATAR_MAX_BYTES) {
        file.file.destroy(new Error("too_large"));
      }
    });

    try {
      await pipeline(file.file, createWriteStream(absolute));
    } catch {
      await unlink(absolute).catch(() => undefined);
      throw new HttpError(400, "upload_failed", "Avatar upload failed. Keep images under 1 MB.");
    }

    if (size > AVATAR_MAX_BYTES) {
      await unlink(absolute).catch(() => undefined);
      throw new HttpError(400, "too_large", "Avatar must be 1 MB or smaller.");
    }

    const avatarUrl = `/api/avatars/${filename}`;
    const updated = await getPrisma().user.update({
      where: { id: auth.user.id },
      data: { avatarUrl },
      include: { prefs: true },
    });

    await writeAuditLog({
      actorId: auth.user.id,
      action: "profile.avatar_upload",
      target: auth.user.id,
    });

    return sessionPayload({
      sessionId: auth.sessionId,
      csrfToken: auth.csrfToken,
      user: updated,
    });
  });
};

function extensionForMime(mime: string): string {
  switch (mime) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return "bin";
  }
}

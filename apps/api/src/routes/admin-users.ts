import {
  createUserRequestSchema,
  updateUserRequestSchema,
  userListQuerySchema,
  userListResponseSchema,
} from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import type { AppConfig } from "../config.js";
import { issueEmailToken } from "../email-tokens.js";
import { sendEmail } from "../email/send.js";
import {
  accountApprovedTemplate,
  accountDeniedTemplate,
  passwordResetTemplate,
} from "../email/templates.js";
import { HttpError } from "../errors.js";
import { hashPassword } from "../password.js";
import { getPrisma } from "../prisma.js";
import { destroyAllSessionsForUser, requireAdmin, requireCsrf } from "../session.js";
import { getPublicUrl, getSiteName, isEmailConfigured } from "../settings.js";
import {
  assertKeepsActiveAdmin,
  avatarUrlForBuiltin,
  findUserById,
  toPublicUser,
} from "../users.js";
import { parseBody, parseQuery } from "../validate.js";

export const adminUserRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;
  app.get("/api/admin/users", async (request) => {
    requireAdmin(request);
    const query = parseQuery(userListQuerySchema, request.query);

    const users = await getPrisma().user.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.role ? { role: query.role } : {}),
        ...(query.q
          ? {
              OR: [
                { displayName: { contains: query.q, mode: "insensitive" } },
                { email: { contains: query.q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: { prefs: true },
      orderBy: [{ createdAt: "asc" }],
      take: 200,
    });

    return userListResponseSchema.parse({
      users: users.map(toPublicUser),
    });
  });

  app.get("/api/admin/users/:id", async (request) => {
    requireAdmin(request);
    const { id } = request.params as { id: string };
    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }
    return { user: toPublicUser(user) };
  });

  app.post("/api/admin/users", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const body = parseBody(createUserRequestSchema, request.body);

    const existing = await getPrisma().user.findUnique({ where: { email: body.email } });
    if (existing) {
      throw new HttpError(409, "email_taken", "That email is already in use.");
    }

    const passwordHash = await hashPassword(body.password);
    const created = await getPrisma().user.create({
      data: {
        email: body.email,
        displayName: body.displayName,
        passwordHash,
        role: body.role,
        status: body.status,
        avatarUrl: avatarUrlForBuiltin("orb-green"),
        prefs: { create: {} },
      },
      include: { prefs: true },
    });

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.user_create",
      target: created.id,
      meta: { role: created.role, status: created.status },
    });

    return { user: toPublicUser(created) };
  });

  app.patch("/api/admin/users/:id", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const body = parseBody(updateUserRequestSchema, request.body);

    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }

    await assertKeepsActiveAdmin({
      user,
      nextRole: body.role,
      nextStatus: body.status,
    });

    if (body.email && body.email !== user.email) {
      const taken = await getPrisma().user.findUnique({ where: { email: body.email } });
      if (taken) {
        throw new HttpError(409, "email_taken", "That email is already in use.");
      }
    }

    const passwordHash = body.password ? await hashPassword(body.password) : undefined;
    const updated = await getPrisma().user.update({
      where: { id },
      data: {
        displayName: body.displayName,
        email: body.email,
        role: body.role,
        status: body.status,
        ...(passwordHash ? { passwordHash } : {}),
      },
      include: { prefs: true },
    });

    if (body.status === "disabled" || (body.password && id !== auth.user.id)) {
      await destroyAllSessionsForUser(id);
    }

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.user_update",
      target: id,
      meta: {
        fields: Object.keys(body).filter((key) => key !== "password"),
        passwordChanged: Boolean(body.password),
      },
    });

    return { user: toPublicUser(updated) };
  });

  app.post("/api/admin/users/:id/disable", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }

    await assertKeepsActiveAdmin({ user, nextStatus: "disabled" });

    const updated = await getPrisma().user.update({
      where: { id },
      data: { status: "disabled" },
      include: { prefs: true },
    });
    await destroyAllSessionsForUser(id);

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.user_disable",
      target: id,
    });

    return { user: toPublicUser(updated) };
  });

  app.post("/api/admin/users/:id/enable", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }

    const updated = await getPrisma().user.update({
      where: { id },
      data: { status: "active" },
      include: { prefs: true },
    });

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.user_enable",
      target: id,
    });

    return { user: toPublicUser(updated) };
  });

  app.delete("/api/admin/users/:id", async (request, reply) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }

    await assertKeepsActiveAdmin({ user, deleting: true });

    await getPrisma().user.delete({ where: { id } });
    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.user_delete",
      target: id,
      meta: { email: user.email, displayName: user.displayName },
    });

    return reply.code(204).send();
  });

  app.post("/api/admin/users/:id/approve", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }

    const updated = await getPrisma().user.update({
      where: { id },
      data: { status: "active" },
      include: { prefs: true },
    });

    if (await isEmailConfigured()) {
      const siteName = await getSiteName();
      const publicUrl = await getPublicUrl();
      await sendEmail(config, {
        to: updated.email,
        content: accountApprovedTemplate({
          siteName,
          displayName: updated.displayName,
          loginUrl: `${publicUrl.replace(/\/$/, "")}/login`,
        }),
      }).catch(() => undefined);
    }

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.user_approve",
      target: id,
    });

    return { user: toPublicUser(updated) };
  });

  app.post("/api/admin/users/:id/deny", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }

    const updated = await getPrisma().user.update({
      where: { id },
      data: { status: "denied" },
      include: { prefs: true },
    });
    await destroyAllSessionsForUser(id);

    if (await isEmailConfigured()) {
      const siteName = await getSiteName();
      await sendEmail(config, {
        to: updated.email,
        content: accountDeniedTemplate({
          siteName,
          displayName: updated.displayName,
        }),
      }).catch(() => undefined);
    }

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.user_deny",
      target: id,
    });

    return { user: toPublicUser(updated) };
  });

  app.post("/api/admin/users/:id/force-password-reset", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const user = await findUserById(id);
    if (!user) {
      throw new HttpError(404, "not_found", "User not found.");
    }
    if (!(await isEmailConfigured())) {
      throw new HttpError(
        503,
        "email_not_configured",
        "Configure email in Admin → Settings before sending reset links.",
      );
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
    await destroyAllSessionsForUser(id);

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.force_password_reset",
      target: id,
    });

    return { ok: true };
  });
};

import {
  createInviteRequestSchema,
  inviteCodeSchema,
  inviteListResponseSchema,
} from "@arcadehub/shared";
import { randomBytes } from "node:crypto";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import { HttpError } from "../errors.js";
import { getPrisma } from "../prisma.js";
import { requireAdmin, requireCsrf } from "../session.js";
import { parseBody } from "../validate.js";

export const adminInviteRoutes: FastifyPluginAsync = async (app) => {
  app.get("/api/admin/invites", async (request) => {
    requireAdmin(request);
    const invites = await getPrisma().inviteCode.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return inviteListResponseSchema.parse({
      invites: invites.map((invite) =>
        inviteCodeSchema.parse({
          id: invite.id,
          code: invite.code,
          maxUses: invite.maxUses,
          uses: invite.uses,
          expiresAt: invite.expiresAt?.toISOString() ?? null,
          createdAt: invite.createdAt.toISOString(),
          createdBy: invite.createdBy,
        }),
      ),
    });
  });

  app.post("/api/admin/invites", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const body = parseBody(createInviteRequestSchema, request.body);
    const code = randomBytes(6).toString("base64url").toUpperCase();
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new HttpError(400, "validation_error", "Invalid expiry date.");
    }

    const invite = await getPrisma().inviteCode.create({
      data: {
        code,
        maxUses: body.maxUses,
        expiresAt,
        createdBy: auth.user.id,
      },
    });

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.invite_create",
      target: invite.id,
      meta: { maxUses: invite.maxUses },
    });

    return {
      invite: inviteCodeSchema.parse({
        id: invite.id,
        code: invite.code,
        maxUses: invite.maxUses,
        uses: invite.uses,
        expiresAt: invite.expiresAt?.toISOString() ?? null,
        createdAt: invite.createdAt.toISOString(),
        createdBy: invite.createdBy,
      }),
    };
  });

  app.delete("/api/admin/invites/:id", async (request, reply) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const existing = await getPrisma().inviteCode.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, "not_found", "Invite not found.");
    }
    await getPrisma().inviteCode.delete({ where: { id } });
    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.invite_delete",
      target: id,
    });
    return reply.code(204).send();
  });
};

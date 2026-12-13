import type { FastifyPluginAsync } from "fastify";
import { getPrisma } from "../prisma.js";
import { requireActiveUser, requireCsrf } from "../session.js";

export const notificationRoutes: FastifyPluginAsync = async (app) => {
  app.get("/api/notifications", async (request) => {
    const auth = requireActiveUser(request);
    const rows = await getPrisma().notification.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return {
      notifications: rows.map((row) => ({
        id: row.id,
        type: row.type,
        payload: row.payload as Record<string, unknown>,
        createdAt: row.createdAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
      })),
      unread: rows.filter((row) => !row.readAt).length,
    };
  });

  app.post("/api/notifications/read-all", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    await getPrisma().notification.updateMany({
      where: { userId: auth.user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  });

  app.post("/api/notifications/:id/read", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    await getPrisma().notification.updateMany({
      where: { id, userId: auth.user.id },
      data: { readAt: new Date() },
    });
    return { ok: true };
  });
};

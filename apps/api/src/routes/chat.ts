import { chatPostSchema, settingKeys } from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { HttpError } from "../errors.js";
import { getPrisma } from "../prisma.js";
import { requireActiveUser, requireCsrf } from "../session.js";
import { getSetting } from "../settings.js";
import { parseBody } from "../validate.js";

async function chatEnabled(): Promise<boolean> {
  const raw = await getSetting(settingKeys.featureChat);
  return raw === undefined ? true : raw === "true";
}

const lastPost = new Map<string, number>();

export const chatRoutes: FastifyPluginAsync = async (app) => {
  app.get("/api/chat/:channel", async (request) => {
    requireActiveUser(request);
    if (!(await chatEnabled())) {
      throw new HttpError(403, "chat_off", "Chat is turned off.");
    }
    const { channel } = request.params as { channel: string };
    if (!/^[a-z0-9_:-]{1,64}$/i.test(channel)) {
      throw new HttpError(400, "bad_channel", "Invalid chat channel.");
    }
    const rows = await getPrisma().chatMessage.findMany({
      where: { channel, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { user: { select: { displayName: true } } },
    });
    return {
      messages: rows
        .reverse()
        .map((row) => ({
          id: row.id,
          channel: row.channel,
          userId: row.userId,
          displayName: row.user.displayName,
          body: row.body,
          createdAt: row.createdAt.toISOString(),
        })),
    };
  });

  app.post("/api/chat/:channel", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    if (!(await chatEnabled())) {
      throw new HttpError(403, "chat_off", "Chat is turned off.");
    }
    const { channel } = request.params as { channel: string };
    if (!/^[a-z0-9_:-]{1,64}$/i.test(channel)) {
      throw new HttpError(400, "bad_channel", "Invalid chat channel.");
    }
    const now = Date.now();
    const prev = lastPost.get(auth.user.id) ?? 0;
    if (now - prev < 1000) {
      throw new HttpError(429, "rate_limited", "Slow down — one message per second.");
    }
    lastPost.set(auth.user.id, now);

    const body = parseBody(chatPostSchema, request.body);
    const row = await getPrisma().chatMessage.create({
      data: {
        channel,
        userId: auth.user.id,
        body: body.body,
      },
      include: { user: { select: { displayName: true } } },
    });

    // Keep the last 500 messages per channel.
    const extra = await getPrisma().chatMessage.findMany({
      where: { channel },
      orderBy: { createdAt: "desc" },
      skip: 500,
      select: { id: true },
    });
    if (extra.length > 0) {
      await getPrisma().chatMessage.deleteMany({
        where: { id: { in: extra.map((item) => item.id) } },
      });
    }

    return {
      message: {
        id: row.id,
        channel: row.channel,
        userId: row.userId,
        displayName: row.user.displayName,
        body: row.body,
        createdAt: row.createdAt.toISOString(),
      },
    };
  });
};

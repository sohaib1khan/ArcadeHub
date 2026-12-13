import {
  friendRequestSchema,
  inviteFriendToGameSchema,
  type FriendshipView,
} from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import { HttpError } from "../errors.js";
import { getPrisma } from "../prisma.js";
import { requireActiveUser, requireCsrf } from "../session.js";
import { getSetting } from "../settings.js";
import { settingKeys } from "@arcadehub/shared";
import { parseBody } from "../validate.js";

async function friendsEnabled(): Promise<boolean> {
  const raw = await getSetting(settingKeys.featureFriends);
  return raw === undefined ? true : raw === "true";
}

function view(
  row: {
    id: string;
    userId: string;
    friendId: string;
    status: "pending" | "accepted";
    createdAt: Date;
    user: { id: string; displayName: string; avatarUrl: string | null };
    friend: { id: string; displayName: string; avatarUrl: string | null };
  },
  me: string,
): FriendshipView {
  const incoming = row.friendId === me;
  const other = incoming ? row.user : row.friend;
  return {
    id: row.id,
    userId: row.userId,
    friendId: row.friendId,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    other: {
      id: other.id,
      displayName: other.displayName,
      avatarUrl: other.avatarUrl,
    },
    incoming,
  };
}

export const friendRoutes: FastifyPluginAsync = async (app) => {
  app.get("/api/friends", async (request) => {
    const auth = requireActiveUser(request);
    if (!(await friendsEnabled())) {
      throw new HttpError(403, "friends_off", "Friends are turned off.");
    }
    const rows = await getPrisma().friendship.findMany({
      where: {
        OR: [{ userId: auth.user.id }, { friendId: auth.user.id }],
      },
      include: {
        user: { select: { id: true, displayName: true, avatarUrl: true } },
        friend: { select: { id: true, displayName: true, avatarUrl: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return { friends: rows.map((row) => view(row, auth.user.id)) };
  });

  app.post("/api/friends/request", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    if (!(await friendsEnabled())) {
      throw new HttpError(403, "friends_off", "Friends are turned off.");
    }
    const body = parseBody(friendRequestSchema, request.body);
    const target = await getPrisma().user.findFirst({
      where: {
        displayName: body.displayName,
        status: "active",
        id: { not: auth.user.id },
      },
    });
    if (!target) {
      throw new HttpError(404, "not_found", "No active player with that display name.");
    }

    const existing = await getPrisma().friendship.findFirst({
      where: {
        OR: [
          { userId: auth.user.id, friendId: target.id },
          { userId: target.id, friendId: auth.user.id },
        ],
      },
    });
    if (existing) {
      throw new HttpError(409, "exists", "A friendship or request already exists.");
    }

    const row = await getPrisma().friendship.create({
      data: { userId: auth.user.id, friendId: target.id, status: "pending" },
      include: {
        user: { select: { id: true, displayName: true, avatarUrl: true } },
        friend: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });

    await getPrisma().notification.create({
      data: {
        userId: target.id,
        type: "friend_request",
        payload: {
          fromUserId: auth.user.id,
          fromDisplayName: auth.user.displayName,
          friendshipId: row.id,
        },
      },
    });

    return { friendship: view(row, auth.user.id) };
  });

  app.post("/api/friends/:id/accept", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const row = await getPrisma().friendship.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, displayName: true, avatarUrl: true } },
        friend: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });
    if (!row || row.friendId !== auth.user.id || row.status !== "pending") {
      throw new HttpError(404, "not_found", "Friend request not found.");
    }
    const updated = await getPrisma().friendship.update({
      where: { id },
      data: { status: "accepted" },
      include: {
        user: { select: { id: true, displayName: true, avatarUrl: true } },
        friend: { select: { id: true, displayName: true, avatarUrl: true } },
      },
    });
    await getPrisma().notification.create({
      data: {
        userId: row.userId,
        type: "friend_accepted",
        payload: {
          byUserId: auth.user.id,
          byDisplayName: auth.user.displayName,
        },
      },
    });
    return { friendship: view(updated, auth.user.id) };
  });

  app.post("/api/friends/:id/decline", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const row = await getPrisma().friendship.findUnique({ where: { id } });
    if (!row || (row.friendId !== auth.user.id && row.userId !== auth.user.id)) {
      throw new HttpError(404, "not_found", "Friend request not found.");
    }
    await getPrisma().friendship.delete({ where: { id } });
    return { ok: true };
  });

  app.post("/api/friends/invite-game", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const body = parseBody(inviteFriendToGameSchema, request.body);
    const friendship = await getPrisma().friendship.findFirst({
      where: {
        status: "accepted",
        OR: [
          { userId: auth.user.id, friendId: body.friendId },
          { userId: body.friendId, friendId: auth.user.id },
        ],
      },
    });
    if (!friendship) {
      throw new HttpError(403, "forbidden", "You can only invite accepted friends.");
    }
    await getPrisma().notification.create({
      data: {
        userId: body.friendId,
        type: "game_invite",
        payload: {
          fromUserId: auth.user.id,
          fromDisplayName: auth.user.displayName,
          gameSlug: body.gameSlug,
          roomId: body.roomId,
          roomCode: body.roomCode ?? null,
        },
      },
    });
    await writeAuditLog({
      actorId: auth.user.id,
      action: "friends.invite_game",
      target: body.friendId,
      meta: { gameSlug: body.gameSlug, roomId: body.roomId },
    });
    return { ok: true };
  });
};

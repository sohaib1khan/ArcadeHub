import { matchResultRequestSchema } from "@arcadehub/shared";
import type { Prisma } from "@prisma/client";
import type { FastifyPluginAsync } from "fastify";
import { timingSafeEqual } from "node:crypto";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { applyMatchResults } from "../games/elo.js";
import { readInternalKey } from "../game-token.js";
import { getPrisma } from "../prisma.js";
import { parseBody } from "../validate.js";

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export const internalRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.post("/api/internal/match-result", async (request) => {
    const expected = await readInternalKey(config.dataDir);
    const header = request.headers["x-internal-key"];
    const provided = Array.isArray(header) ? header[0] : header;
    if (!provided || !safeEqual(provided, expected)) {
      throw new HttpError(401, "unauthorized", "Invalid internal key.");
    }

    const body = parseBody(matchResultRequestSchema, request.body);
    const game = await getPrisma().game.findFirst({
      where: { slug: body.gameSlug, archived: false },
    });
    if (!game) {
      throw new HttpError(404, "not_found", "Game not found.");
    }

    await applyMatchResults({
      gameId: game.id,
      roomId: body.roomId,
      players: body.players,
      result: body.result as Prisma.InputJsonValue | undefined,
    });

    return { ok: true };
  });
};

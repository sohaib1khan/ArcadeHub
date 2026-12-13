import type { FastifyPluginAsync } from "fastify";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { verifyGameToken } from "../game-token.js";

/**
 * External / custom game servers call this to check ArcadeHub game tokens.
 * The short-lived token is the credential — no CSRF or session cookie required.
 */
export const gameTokenRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.post(
    "/api/game-tokens/verify",
    {
      config: {
        rateLimit: { max: 120, timeWindow: "1 minute" },
      },
    },
    async (request) => {
      const body = request.body as { token?: string } | undefined;
      const header = request.headers.authorization;
      const bearer =
        typeof header === "string" && header.toLowerCase().startsWith("bearer ")
          ? header.slice(7).trim()
          : undefined;
      const token = (body?.token || bearer || "").trim();
      if (!token) {
        throw new HttpError(400, "missing_token", "Pass token in JSON body or Authorization: Bearer.");
      }
      try {
        const payload = await verifyGameToken(config.dataDir, token);
        return {
          ok: true,
          userId: payload.userId,
          displayName: payload.displayName,
          gameSlug: payload.gameSlug,
          exp: payload.exp,
        };
      } catch {
        throw new HttpError(401, "invalid_token", "Game token is invalid or expired.");
      }
    },
  );
};

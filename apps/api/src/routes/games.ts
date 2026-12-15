import { submitScoreRequestSchema } from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { signGameToken } from "../game-token.js";
import {
  areLeaderboardsEnabled,
  getEloLeaderboard,
  getLeaderboard,
  submitSoloScore,
} from "../games/scores.js";
import { getPublicGameBySlug, listPublicGames } from "../games/store.js";
import { getPrisma } from "../prisma.js";
import { requireActiveUser, requireCsrf } from "../session.js";
import { browserReachableUrl } from "../public-host.js";
import { getGameServerUrl, isPublicDemoEnabled } from "../settings.js";
import { prefsFromRow } from "../users.js";
import { parseBody } from "../validate.js";

export const publicGameRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  async function clientGameServerUrl(request: { headers: Record<string, string | string[] | undefined> }) {
    return browserReachableUrl(await getGameServerUrl(), request);
  }

  /** Token for the global Colyseus lobby (presence + live chat relay). */
  app.get("/api/lobby/session", async (request) => {
    const auth = requireActiveUser(request);
    const gameToken = await signGameToken(config.dataDir, {
      userId: auth.user.id,
      displayName: auth.user.displayName,
      gameSlug: "lobby",
    });
    return {
      serverUrl: await clientGameServerUrl(request),
      gameToken,
    };
  });

  app.get("/api/games", async (request) => {
    const publicDemo = await isPublicDemoEnabled();
    const payload = await listPublicGames(config.dataDir);
    // Public demo off → visitors see nothing; signed-in members still browse the catalog.
    if (!publicDemo && !request.auth) {
      return { ...payload, games: [], featured: null, publicDemo: false };
    }
    return payload;
  });

  app.get("/api/games/:slug", async (request) => {
    const { slug } = request.params as { slug: string };
    const publicDemo = await isPublicDemoEnabled();
    if (!publicDemo && !request.auth) {
      throw new HttpError(404, "not_found", "Game not found.");
    }
    const game = await getPublicGameBySlug(config.dataDir, slug);
    if (!game) {
      throw new HttpError(404, "not_found", "Game not found.");
    }
    return { game };
  });

  /** Session-backed player payload for the play page ↔ SDK handshake. */
  app.get("/api/play/:slug/session", async (request) => {
    const auth = requireActiveUser(request);
    const { slug } = request.params as { slug: string };
    const game = await getPublicGameBySlug(config.dataDir, slug);
    if (!game) {
      throw new HttpError(404, "not_found", "Game not found.");
    }

    const row = await getPrisma().game.findFirst({
      where: { slug, archived: false, enabled: true },
      select: { customServerUrl: true, manifestJson: true },
    });
    const manifest = (row?.manifestJson ?? {}) as { multiplayer?: string; crossOriginIsolated?: boolean };
    const customServerUrl = row?.customServerUrl ?? null;
    const useCustom =
      Boolean(customServerUrl) &&
      (manifest.multiplayer === "custom-server" || Boolean(customServerUrl));

    const gameToken = await signGameToken(config.dataDir, {
      userId: auth.user.id,
      displayName: auth.user.displayName,
      gameSlug: slug,
    });

    return {
      game,
      player: {
        id: auth.user.id,
        displayName: auth.user.displayName,
        avatarUrl: auth.user.avatarUrl,
        prefs: (() => {
          const p = prefsFromRow(auth.user.prefs);
          return {
            textScale: p.textScale,
            highContrast: p.highContrast,
            reducedMotion: p.reducedMotion,
            colorblindMode: p.colorblindMode,
            sfxVolume: p.sfxVolume,
            musicVolume: p.musicVolume,
          };
        })(),
      },
      // custom-server games talk to the admin-configured WebSocket URL.
      // Built-in Colyseus URL rewrites loopback → LAN Host when needed.
      serverUrl:
        useCustom && customServerUrl
          ? browserReachableUrl(customServerUrl, request)
          : await clientGameServerUrl(request),
      customServer: useCustom,
      crossOriginIsolated: Boolean(manifest.crossOriginIsolated),
      gameToken,
    };
  });

  app.post(
    "/api/play/:slug/score",
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: "1 minute",
        },
      },
    },
    async (request) => {
      const auth = requireActiveUser(request);
      requireCsrf(request);
      if (!(await areLeaderboardsEnabled())) {
        throw new HttpError(403, "leaderboards_off", "Leaderboards are turned off.");
      }
      const { slug } = request.params as { slug: string };
      const body = parseBody(submitScoreRequestSchema, request.body);
      const row = await getPrisma().game.findFirst({
        where: { slug, archived: false, enabled: true },
      });
      if (!row) {
        throw new HttpError(404, "not_found", "Game not found.");
      }
      return submitSoloScore({
        userId: auth.user.id,
        gameId: row.id,
        score: body.score,
      });
    },
  );

  app.get("/api/games/:slug/leaderboard", async (request) => {
    const { slug } = request.params as { slug: string };
    const query = request.query as { kind?: string };
    const kind = query.kind === "elo" ? "elo" : "score";
    const enabled = await areLeaderboardsEnabled();
    const game = await getPrisma().game.findFirst({
      where: { slug, archived: false, enabled: true },
    });
    if (!game) {
      throw new HttpError(404, "not_found", "Game not found.");
    }

    if (!enabled) {
      return {
        gameSlug: game.slug,
        gameName: game.name,
        enabled: false,
        kind,
        entries: [],
        viewerBestScore: null,
        viewerElo: null,
      };
    }

    const publicDemo = await isPublicDemoEnabled();
    const viewer = request.auth?.user;
    const anonymize = !viewer && publicDemo;

    // Visitors may only see anonymized boards when public demo is on.
    if (!viewer && !publicDemo) {
      throw new HttpError(401, "unauthorized", "Sign in to view the leaderboard.");
    }

    if (kind === "elo") {
      const { entries, viewerElo } = await getEloLeaderboard({
        gameId: game.id,
        viewerId: viewer?.id,
        anonymize,
      });
      return {
        gameSlug: game.slug,
        gameName: game.name,
        enabled: true,
        kind: "elo" as const,
        entries,
        viewerBestScore: viewerElo,
        viewerElo,
      };
    }

    const { entries, viewerBestScore } = await getLeaderboard({
      gameId: game.id,
      viewerId: viewer?.id,
      anonymize,
    });

    return {
      gameSlug: game.slug,
      gameName: game.name,
      enabled: true,
      kind: "score" as const,
      entries,
      viewerBestScore,
      viewerElo: null,
    };
  });
};

import type { LeaderboardEntry, SubmitScoreResponse } from "@arcadehub/shared";
import { getPrisma } from "../prisma.js";
import { settingKeys } from "@arcadehub/shared";
import { getSetting } from "../settings.js";

export async function areLeaderboardsEnabled(): Promise<boolean> {
  const raw = await getSetting(settingKeys.featureLeaderboards);
  if (raw === undefined) return true;
  return raw === "true";
}

export async function submitSoloScore(opts: {
  userId: string;
  gameId: string;
  score: number;
}): Promise<SubmitScoreResponse> {
  const score = Math.floor(opts.score);
  const existing = await getPrisma().rating.findUnique({
    where: {
      userId_gameId: { userId: opts.userId, gameId: opts.gameId },
    },
  });

  const previousBest = existing?.bestScore ?? 0;
  const bestScore = Math.max(previousBest, score);
  const personalBest = score > previousBest;

  await getPrisma().rating.upsert({
    where: {
      userId_gameId: { userId: opts.userId, gameId: opts.gameId },
    },
    create: {
      userId: opts.userId,
      gameId: opts.gameId,
      bestScore: score,
    },
    update: {
      bestScore,
    },
  });

  return { ok: true, bestScore, personalBest };
}

export async function getLeaderboard(opts: {
  gameId: string;
  limit?: number;
  viewerId?: string;
  anonymize?: boolean;
}): Promise<{ entries: LeaderboardEntry[]; viewerBestScore: number | null }> {
  const limit = opts.limit ?? 20;
  const rows = await getPrisma().rating.findMany({
    where: { gameId: opts.gameId, bestScore: { gt: 0 } },
    orderBy: [{ bestScore: "desc" }, { updatedAt: "asc" }],
    take: limit,
    include: {
      user: {
        select: { id: true, displayName: true, avatarUrl: true, status: true },
      },
    },
  });

  const entries: LeaderboardEntry[] = rows
    .filter((row) => row.user.status === "active")
    .map((row, index) => ({
      rank: index + 1,
      userId: row.userId,
      displayName: opts.anonymize ? `Player ${index + 1}` : row.user.displayName,
      avatarUrl: opts.anonymize ? null : row.user.avatarUrl,
      bestScore: row.bestScore,
      updatedAt: row.updatedAt.toISOString(),
    }));

  let viewerBestScore: number | null = null;
  if (opts.viewerId) {
    const mine = await getPrisma().rating.findUnique({
      where: {
        userId_gameId: { userId: opts.viewerId, gameId: opts.gameId },
      },
    });
    viewerBestScore = mine?.bestScore ?? null;
  }

  return { entries, viewerBestScore };
}

/** Elo ladder for turn-based / online games (any rating row with matches played). */
export async function getEloLeaderboard(opts: {
  gameId: string;
  limit?: number;
  viewerId?: string;
  anonymize?: boolean;
}): Promise<{
  entries: Array<{
    rank: number;
    userId: string;
    displayName: string;
    avatarUrl: string | null;
    bestScore: number;
    elo: number;
    wins: number;
    losses: number;
    draws: number;
    updatedAt: string;
  }>;
  viewerElo: number | null;
}> {
  const limit = opts.limit ?? 20;
  const rows = await getPrisma().rating.findMany({
    where: {
      gameId: opts.gameId,
      OR: [{ wins: { gt: 0 } }, { losses: { gt: 0 } }, { draws: { gt: 0 } }],
    },
    orderBy: [{ elo: "desc" }, { updatedAt: "asc" }],
    take: limit,
    include: {
      user: {
        select: { id: true, displayName: true, avatarUrl: true, status: true },
      },
    },
  });

  const entries = rows
    .filter((row) => row.user.status === "active")
    .map((row, index) => ({
      rank: index + 1,
      userId: row.userId,
      displayName: opts.anonymize ? `Player ${index + 1}` : row.user.displayName,
      avatarUrl: opts.anonymize ? null : row.user.avatarUrl,
      bestScore: row.elo,
      elo: row.elo,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      updatedAt: row.updatedAt.toISOString(),
    }));

  let viewerElo: number | null = null;
  if (opts.viewerId) {
    const mine = await getPrisma().rating.findUnique({
      where: {
        userId_gameId: { userId: opts.viewerId, gameId: opts.gameId },
      },
    });
    viewerElo = mine?.elo ?? null;
  }

  return { entries, viewerElo };
}

import { eloPair } from "@arcadehub/shared";
import type { MatchOutcome, Prisma } from "@prisma/client";
import { getPrisma } from "../prisma.js";

export async function applyMatchResults(opts: {
  gameId: string;
  roomId: string;
  players: Array<{ userId: string; outcome: MatchOutcome; score?: number }>;
  result?: Prisma.InputJsonValue;
}): Promise<void> {
  const prisma = getPrisma();
  const ratings = await Promise.all(
    opts.players.map(async (player) => {
      const row = await prisma.rating.upsert({
        where: { userId_gameId: { userId: player.userId, gameId: opts.gameId } },
        create: { userId: player.userId, gameId: opts.gameId },
        update: {},
      });
      return { ...player, elo: row.elo };
    }),
  );

  // 1v1 Elo; multi-player draws leave ratings alone for now.
  let eloAfter = new Map(ratings.map((r) => [r.userId, r.elo]));
  if (ratings.length === 2) {
    const [a, b] = ratings as [typeof ratings[0], typeof ratings[1]];
    const scoreA: 0 | 0.5 | 1 =
      a.outcome === "win" ? 1 : a.outcome === "draw" ? 0.5 : 0;
    const next = eloPair(a.elo, b.elo, scoreA);
    eloAfter.set(a.userId, next.nextA);
    eloAfter.set(b.userId, next.nextB);
  }

  const match = await prisma.match.create({
    data: {
      gameId: opts.gameId,
      roomId: opts.roomId,
      endedAt: new Date(),
      result: opts.result,
      players: {
        create: ratings.map((player) => ({
          userId: player.userId,
          outcome: player.outcome,
          score: player.score,
          eloBefore: player.elo,
          eloAfter: eloAfter.get(player.userId) ?? player.elo,
        })),
      },
    },
  });
  void match;

  for (const player of ratings) {
    const after = eloAfter.get(player.userId) ?? player.elo;
    await prisma.rating.update({
      where: { userId_gameId: { userId: player.userId, gameId: opts.gameId } },
      data: {
        elo: after,
        wins: player.outcome === "win" ? { increment: 1 } : undefined,
        losses: player.outcome === "loss" ? { increment: 1 } : undefined,
        draws: player.outcome === "draw" ? { increment: 1 } : undefined,
      },
    });
  }
}

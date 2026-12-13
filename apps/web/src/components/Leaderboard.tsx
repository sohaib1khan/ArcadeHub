import { useEffect, useState } from "react";
import type { LeaderboardResponse } from "@arcadehub/shared";
import { api, ApiRequestError } from "../api";

export function Leaderboard({
  slug,
  kind = "score",
}: {
  slug: string;
  kind?: "score" | "elo";
}) {
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qs = kind === "elo" ? "?kind=elo" : "";
    void api<LeaderboardResponse>(`/api/games/${slug}/leaderboard${qs}`)
      .then(setBoard)
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Could not load leaderboard.");
      });
  }, [slug, kind]);

  if (error) {
    return (
      <p className="field-hint" role="status">
        {error}
      </p>
    );
  }
  if (!board) {
    return (
      <p className="field-hint" role="status">
        Loading leaderboard…
      </p>
    );
  }
  if (!board.enabled) {
    return (
      <p className="field-hint" role="status">
        Leaderboards are turned off.
      </p>
    );
  }

  const elo = board.kind === "elo";

  return (
    <div className="leaderboard">
      <h2 className="section-title">{elo ? "Elo ladder" : "Leaderboard"}</h2>
      {elo && board.viewerElo != null ? (
        <p className="field-hint">Your Elo: {board.viewerElo}</p>
      ) : null}
      {!elo && board.viewerBestScore !== null ? (
        <p className="field-hint">Your best: {board.viewerBestScore}</p>
      ) : null}
      {board.entries.length === 0 ? (
        <p>{elo ? "No rated matches yet." : "No scores yet. Be the first."}</p>
      ) : null}
      <ol className="leaderboard-list">
        {board.entries.map((entry) => (
          <li key={`${entry.userId}-${entry.rank}`}>
            <span className="leaderboard-rank">#{entry.rank}</span>
            <span className="leaderboard-name">{entry.displayName}</span>
            <span className="leaderboard-score">
              {elo
                ? `${entry.elo ?? entry.bestScore} (${entry.wins ?? 0}-${entry.losses ?? 0}-${entry.draws ?? 0})`
                : entry.bestScore}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

import { Link } from "react-router-dom";
import type { PublicGame } from "@arcadehub/shared";
import { useAuth } from "../auth";

export function GameCard({ game }: { game: PublicGame }) {
  const { user } = useAuth();
  const reducedMotion =
    user?.prefs.reducedMotion ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  return (
    <Link to={`/games/${game.slug}`} className="game-card">
      <div className="game-card-media">
        {game.demoUrl && !reducedMotion ? (
          <video
            className="game-card-video"
            src={game.demoUrl}
            poster={game.thumbnailUrl}
            muted
            playsInline
            loop
            preload="metadata"
            onMouseEnter={(event) => {
              void event.currentTarget.play().catch(() => undefined);
            }}
            onMouseLeave={(event) => {
              event.currentTarget.pause();
              event.currentTarget.currentTime = 0;
            }}
            onFocus={(event) => {
              void event.currentTarget.play().catch(() => undefined);
            }}
            onBlur={(event) => {
              event.currentTarget.pause();
              event.currentTarget.currentTime = 0;
            }}
          />
        ) : (
          <img src={game.thumbnailUrl} alt="" />
        )}
      </div>
      <div className="game-card-body">
        <h2>{game.name}</h2>
        <p>{game.description}</p>
      </div>
    </Link>
  );
}

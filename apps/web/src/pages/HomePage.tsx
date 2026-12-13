import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { PublicGameList } from "@arcadehub/shared";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { FeaturedCarousel } from "../components/FeaturedCarousel";
import { GameCard } from "../components/GameCard";
import { Panel } from "../components/ui";

export function HomePage() {
  const { user, setup } = useAuth();
  const siteName = setup?.siteName ?? "ArcadeHub";
  const [catalog, setCatalog] = useState<PublicGameList | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<PublicGameList>("/api/games")
      .then(setCatalog)
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Could not load games.");
      });
  }, []);

  if (error) {
    return (
      <div className="page">
        <h1 className="display-title">{siteName}</h1>
        <Panel>
          <p role="alert">{error}</p>
        </Panel>
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="page">
        <p role="status">Loading arcade…</p>
      </div>
    );
  }

  if (!catalog.publicDemo && !user) {
    return (
      <div className="page">
        <p className="eyebrow">Members arcade</p>
        <h1 className="display-title">{siteName}</h1>
        <Panel>
          <p className="lede">Sign in to browse and play games.</p>
          <div className="button-row">
            <Link className="btn btn-primary" to="/login">
              Sign in
            </Link>
            <Link className="btn btn-secondary" to="/about">
              About
            </Link>
          </div>
        </Panel>
      </div>
    );
  }

  const featured = catalog.featured;
  const hasSlides = Boolean(featured) || catalog.games.length > 0;

  return (
    <div className="page page-wide">
      <p className="eyebrow">Members arcade</p>
      <h1 className="display-title">{siteName}</h1>

      {hasSlides ? (
        <FeaturedCarousel featured={featured} games={catalog.games} />
      ) : (
        <Panel>
          <p className="lede">
            No games are published yet
            {user?.role === "admin" ? ". Upload one in Admin → Games." : "."}
          </p>
          {user?.role === "admin" ? (
            <Link className="btn btn-primary" to="/admin/games">
              Manage games
            </Link>
          ) : null}
        </Panel>
      )}

      {catalog.games.length > 0 ? (
        <section aria-label="All games">
          <h2 className="section-title">Games</h2>
          <div className="game-grid">
            {catalog.games.map((game) => (
              <GameCard key={game.id} game={game} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

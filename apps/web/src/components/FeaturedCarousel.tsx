import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { PublicGame } from "@arcadehub/shared";
import { useAuth } from "../auth";
import { DemoVideo } from "./DemoVideo";

type Props = {
  featured: PublicGame | null;
  games: PublicGame[];
};

/**
 * Sliding hero for the homepage catalog — featured game first, then the rest.
 */
export function FeaturedCarousel({ featured, games }: Props) {
  const { user } = useAuth();
  const slides = useMemo(() => {
    const list: PublicGame[] = [];
    const seen = new Set<string>();
    if (featured) {
      list.push(featured);
      seen.add(featured.id);
    }
    for (const g of games) {
      if (seen.has(g.id)) continue;
      list.push(g);
      seen.add(g.id);
      if (list.length >= 8) break;
    }
    return list;
  }, [featured, games]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const slideKey = slides.map((s) => s.id).join("|");
  useEffect(() => {
    setIndex(0);
  }, [slideKey]);

  useEffect(() => {
    if (slides.length < 2 || paused) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [slides.length, paused]);

  if (slides.length === 0) return null;

  const game = slides[index] ?? slides[0]!;
  const go = (dir: -1 | 1) => {
    setIndex((i) => (i + dir + slides.length) % slides.length);
  };

  return (
    <section
      className="featured-carousel"
      aria-label="Featured games"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="featured-carousel-track" key={game.id}>
        <div className="featured-carousel-media">
          <DemoVideo src={game.demoUrl} poster={game.thumbnailUrl} title={game.name} />
          <div className="featured-carousel-fade" aria-hidden="true" />
        </div>
        <div className="featured-carousel-copy">
          <p className="featured-carousel-kicker">Now playing</p>
          <h2 className="featured-carousel-title">{game.name}</h2>
          <p className="featured-carousel-desc">{game.description}</p>
          <div className="button-row">
            <Link className="btn btn-primary" to={`/games/${game.slug}`}>
              View game
            </Link>
            {user?.status === "active" ? (
              <Link className="btn btn-secondary" to={`/play/${game.slug}`}>
                Play
              </Link>
            ) : (
              <Link className="btn btn-secondary" to="/login">
                Sign in to play
              </Link>
            )}
          </div>
        </div>
      </div>

      {slides.length > 1 ? (
        <div className="featured-carousel-controls">
          <button
            type="button"
            className="featured-carousel-nav"
            aria-label="Previous game"
            onClick={() => go(-1)}
          >
            ‹
          </button>
          <div className="featured-carousel-dots" role="tablist" aria-label="Slides">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Show ${s.name}`}
                className={i === index ? "dot active" : "dot"}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <button
            type="button"
            className="featured-carousel-nav"
            aria-label="Next game"
            onClick={() => go(1)}
          >
            ›
          </button>
        </div>
      ) : null}
    </section>
  );
}

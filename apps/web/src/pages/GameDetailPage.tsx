import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { PublicGame } from "@arcadehub/shared";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { DemoVideo } from "../components/DemoVideo";
import { Leaderboard } from "../components/Leaderboard";
import { Panel } from "../components/ui";

export function GameDetailPage() {
  const { slug = "" } = useParams();
  const { user } = useAuth();
  const [game, setGame] = useState<PublicGame | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<{ game: PublicGame }>(`/api/games/${slug}`)
      .then((data) => setGame(data.game))
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Game not found.");
      });
  }, [slug]);

  if (error) {
    return (
      <div className="page">
        <h1 className="display-title">Game</h1>
        <Panel>
          <p role="alert">{error}</p>
          <Link className="btn btn-secondary" to="/">
            Back to arcade
          </Link>
        </Panel>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="page">
        <p role="status">Loading game…</p>
      </div>
    );
  }

  const signedIn = user?.status === "active";
  const boardGame = game.multiplayer === "turn-based";
  const localMp = game.multiplayer === "local";
  const realtime = game.multiplayer === "realtime";
  const sharedWorld = game.slug === "quest-town" || game.slug === "night-grid";
  const modePicker = (boardGame || realtime || localMp) && !sharedWorld;
  const enterLabel = game.slug === "night-grid" ? "Enter city" : "Enter town";

  return (
    <div className="page">
      <p className="eyebrow">{game.category}</p>
      <h1 className="display-title">{game.name}</h1>
      <Panel>
        <DemoVideo src={game.demoUrl} poster={game.thumbnailUrl} title={game.name} />
        <p className="lede">{game.description}</p>
        <p>
          Players: {game.players.min}
          {game.players.max !== game.players.min ? `–${game.players.max}` : ""} · Touch:{" "}
          {game.supportsTouch ? "yes" : "no"} · Multiplayer: {game.multiplayer}
          {game.orientation !== "any" ? ` · Best in ${game.orientation}` : ""}
        </p>
        {game.controls.length > 0 ? (
          <>
            <h2 className="section-title">Controls</h2>
            <ul>
              {game.controls.map((control) => (
                <li key={control.action}>
                  <strong>{control.action}</strong>
                  {control.keyboard ? ` — keyboard: ${control.keyboard}` : ""}
                  {control.touch ? ` — touch: ${control.touch}` : ""}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {game.howTo ? (
          <>
            <h2 className="section-title">How to play</h2>
            <div className="howto">
              {game.howTo.split("\n").map((line, i) => (
                <p key={`${i}-${line.slice(0, 24)}`}>{line}</p>
              ))}
            </div>
          </>
        ) : null}
        {game.resources.length > 0 ? (
          <>
            <h2 className="section-title">Guides & videos</h2>
            <ul className="resource-list">
              {game.resources.map((resource) => (
                <li key={resource.url}>
                  <a href={resource.url} target="_blank" rel="noreferrer noopener">
                    {resource.title}
                  </a>
                  <span className="muted"> · {resource.kind}</span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <div className="button-row">
          {!signedIn ? (
            <Link className="btn btn-primary" to="/login">
              Sign in to play
            </Link>
          ) : sharedWorld ? (
            <Link className="btn btn-primary" to={`/play/${game.slug}`}>
              {enterLabel}
            </Link>
          ) : localMp ? (
            <>
              <Link className="btn btn-primary" to={`/play/${game.slug}?mode=solo`}>
                Solo
              </Link>
              {game.hasAI ? (
                <Link className="btn btn-primary" to={`/play/${game.slug}?mode=ai`}>
                  vs Computer
                </Link>
              ) : null}
              <Link className="btn btn-primary" to={`/play/${game.slug}?mode=local`}>
                Local 2P
              </Link>
            </>
          ) : modePicker ? (
            <>
              {game.hasAI ? (
                <Link className="btn btn-primary" to={`/play/${game.slug}?mode=ai`}>
                  vs Computer
                </Link>
              ) : null}
              {realtime ? (
                <Link className="btn btn-primary" to={`/play/${game.slug}?mode=local`}>
                  Local 2P
                </Link>
              ) : null}
              <Link className="btn btn-primary" to={`/play/${game.slug}?mode=quick`}>
                Quick match
              </Link>
              <Link className="btn btn-secondary" to={`/play/${game.slug}?mode=private`}>
                Private room
              </Link>
            </>
          ) : (
            <Link className="btn btn-primary" to={`/play/${game.slug}`}>
              Play
            </Link>
          )}
          <Link className="btn btn-secondary" to="/">
            Back
          </Link>
        </div>
        <Leaderboard slug={game.slug} kind={boardGame || realtime ? "elo" : "score"} />
      </Panel>
    </div>
  );
}

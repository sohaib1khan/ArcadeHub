import { Client, type Room } from "@colyseus/sdk";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { ArcadePlayer, PublicGame } from "@arcadehub/shared";
import { api, ApiRequestError } from "../api";
import { useAuth } from "../auth";
import { Button, Panel } from "../components/ui";

type PlaySession = {
  game: PublicGame;
  player: ArcadePlayer;
  serverUrl: string;
  gameToken: string;
  customServer?: boolean;
  crossOriginIsolated?: boolean;
};

/**
 * Host page for the sandboxed game iframe.
 * Also bridges Colyseus matchmaking for board games via postMessage.
 */
export function PlayGamePage() {
  const { slug = "" } = useParams();
  const [params] = useSearchParams();
  const mode = params.get("mode") ?? "default";
  const roomCode = params.get("code") ?? undefined;
  const inviteFriendId = params.get("invite") ?? undefined;
  const { user, csrfToken } = useAuth();
  const navigate = useNavigate();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const roomRef = useRef<Room | null>(null);
  const [session, setSession] = useState<PlaySession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [musicVolume, setMusicVolume] = useState(user?.prefs.musicVolume ?? 70);
  const [sfxVolume, setSfxVolume] = useState(user?.prefs.sfxVolume ?? 80);
  const [audioMuted, setAudioMuted] = useState(false);
  const csrfRef = useRef(csrfToken);
  csrfRef.current = csrfToken;
  const sessionRef = useRef(session);
  sessionRef.current = session;

  function pushAudioToGame(next?: {
    musicVolume?: number;
    sfxVolume?: number;
    muted?: boolean;
  }) {
    const music = next?.musicVolume ?? musicVolume;
    const sfx = next?.sfxVolume ?? sfxVolume;
    const muted = next?.muted ?? audioMuted;
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: "arcade:audio-set",
        musicVolume: music,
        sfxVolume: sfx,
        muted,
        musicOn: music > 0,
        sfxOn: sfx > 0,
      },
      "*",
    );
  }

  useEffect(() => {
    if (!user) {
      navigate(`/login?next=/play/${slug}`);
      return;
    }
    void api<PlaySession>(`/api/play/${slug}/session`)
      .then((next) => {
        setSession(next);
        setMusicVolume(next.player.prefs.musicVolume ?? 70);
        setSfxVolume(next.player.prefs.sfxVolume ?? 80);
      })
      .catch((err: unknown) => {
        setError(err instanceof ApiRequestError ? err.message : "Could not start game.");
      });
  }, [slug, user, navigate]);

  useEffect(() => {
    return () => {
      void roomRef.current?.leave();
      roomRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    const active = session;

    function onMessage(event: MessageEvent) {
      const iframe = iframeRef.current;
      if (!iframe || event.source !== iframe.contentWindow) return;
      const data = event.data as {
        type?: string;
        requestId?: string;
        status?: string;
        score?: number;
        roomName?: string;
        mode?: string;
        code?: string;
        event?: string;
        payload?: unknown;
      };
      if (!data || typeof data.type !== "string") return;

      if (data.type === "arcade:ready" && data.requestId) {
        iframe.contentWindow?.postMessage(
          {
            type: "arcade:hello",
            requestId: data.requestId,
            player: active.player,
            serverUrl: active.serverUrl,
            gameSlug: active.game.slug,
          },
          "*",
        );
        // Sync toolbar audio levels once the game handshake starts.
        iframe.contentWindow?.postMessage(
          {
            type: "arcade:audio-set",
            musicVolume: active.player.prefs.musicVolume ?? 70,
            sfxVolume: active.player.prefs.sfxVolume ?? 80,
            muted: false,
            musicOn: true,
            sfxOn: true,
          },
          "*",
        );
        return;
      }

      if (data.type === "arcade:get-game-token" && data.requestId) {
        iframe.contentWindow?.postMessage(
          {
            type: "arcade:game-token",
            requestId: data.requestId,
            token: active.gameToken,
          },
          "*",
        );
        return;
      }

      if (data.type === "arcade:join-match" && data.requestId) {
        void (async () => {
          try {
            await roomRef.current?.leave();
            const client = new Client(active.serverUrl);
            const options = { token: active.gameToken, private: data.mode === "private" };
            let room: Room;
            let roomCode = data.code;
            if (data.mode === "join" && data.code) {
              const code = data.code;
              try {
                // Invites use Colyseus roomId; short codes use filterBy(['code']).
                room = await client.joinById(code, options);
              } catch {
                room = await client.join(data.roomName!, { ...options, code });
              }
            } else if (data.mode === "private") {
              roomCode =
                data.code ||
                Math.random().toString(36).slice(2, 8).toUpperCase();
              room = await client.create(data.roomName!, {
                ...options,
                private: true,
                code: roomCode,
              });
            } else {
              room = await client.joinOrCreate(data.roomName!, options);
            }
            roomRef.current = room;
            room.onMessage("*", (type, payload) => {
              iframe.contentWindow?.postMessage(
                { type: "arcade:room-event", event: String(type), payload },
                "*",
              );
            });
            for (const eventName of ["state", "room-chat", "presence", "chat", "players", "bubble"]) {
              room.onMessage(eventName, (payload) => {
                iframe.contentWindow?.postMessage(
                  { type: "arcade:room-event", event: eventName, payload },
                  "*",
                );
              });
            }
            iframe.contentWindow?.postMessage(
              {
                type: "arcade:match-joined",
                requestId: data.requestId,
                roomId: room.roomId,
                code: roomCode,
              },
              "*",
            );
            setStatus(`Room ${room.roomId}`);

            // Friend invite from /friends → private room.
            if (inviteFriendId && csrfRef.current) {
              void api("/api/friends/invite-game", {
                method: "POST",
                csrfToken: csrfRef.current,
                body: {
                  friendId: inviteFriendId,
                  gameSlug: active.game.slug,
                  roomId: room.roomId,
                  roomCode: roomCode || undefined,
                },
              }).catch(() => undefined);
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : "Matchmaking failed";
            setStatus(message);
            iframe.contentWindow?.postMessage(
              {
                type: "arcade:match-joined",
                requestId: data.requestId,
                roomId: "",
                error: message,
              },
              "*",
            );
          }
        })();
        return;
      }

      if (data.type === "arcade:room-send" && data.event) {
        roomRef.current?.send(data.event, data.payload ?? {});
        return;
      }

      if (data.type === "arcade:quest-bundle" && data.requestId) {
        const requestId = data.requestId;
        void (async () => {
          try {
            const [missions, progress] = await Promise.all([
              api<{ missions: unknown }>("/api/quest-town/missions"),
              api<{ progress: unknown }>("/api/quest-town/progress"),
            ]);
            iframe.contentWindow?.postMessage(
              {
                type: "arcade:quest-bundle",
                requestId,
                missions: missions.missions,
                progress: progress.progress,
              },
              "*",
            );
          } catch (err) {
            iframe.contentWindow?.postMessage(
              {
                type: "arcade:quest-bundle",
                requestId,
                missions: { version: 1, missions: [] },
                progress: { active: [], completed: [], inventory: {}, flags: {} },
                error: err instanceof Error ? err.message : "quest load failed",
              },
              "*",
            );
          }
        })();
        return;
      }

      if (data.type === "arcade:quest-save" && data.requestId) {
        const requestId = data.requestId;
        const progress = (data as { progress?: unknown }).progress;
        void (async () => {
          let ok = false;
          try {
            if (!csrfRef.current) throw new Error("missing csrf");
            await api("/api/quest-town/progress", {
              method: "PUT",
              csrfToken: csrfRef.current,
              body: progress,
            });
            ok = true;
          } catch {
            ok = false;
          }
          iframe.contentWindow?.postMessage(
            { type: "arcade:quest-save", requestId, ok },
            "*",
          );
        })();
        return;
      }

      if (data.type === "arcade:submit-score" && data.requestId) {
        const requestId = data.requestId;
        const score = Number(data.score);
        void (async () => {
          let ok = false;
          let label = `Score ${String(data.score ?? "")}`;
          try {
            if (!csrfRef.current || !Number.isFinite(score)) {
              throw new Error("missing csrf or score");
            }
            const result = await api<{ ok: boolean; bestScore: number; personalBest: boolean }>(
              `/api/play/${active.game.slug}/score`,
              {
                method: "POST",
                csrfToken: csrfRef.current,
                body: { score },
              },
            );
            ok = result.ok;
            label = result.personalBest
              ? `New best: ${result.bestScore}`
              : `Score ${score} (best ${result.bestScore})`;
          } catch {
            ok = false;
            label = `Score ${String(data.score ?? "")} (not saved)`;
          }
          iframe.contentWindow?.postMessage({ type: "arcade:score-ack", requestId, ok }, "*");
          setStatus(label);
        })();
        return;
      }

      if (data.type === "arcade:set-status" && typeof data.status === "string") {
        setStatus(data.status);
        return;
      }

      if (data.type === "arcade:fullscreen") {
        void iframe.requestFullscreen?.();
        return;
      }

      if (data.type === "arcade:exit") {
        void roomRef.current?.leave();
        navigate(`/games/${active.game.slug}`);
      }
    }

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [session, navigate, inviteFriendId]);

  // Derive index.html from the thumbnail URL (may include ?v= cache-bust on the PNG).
  const playUrl = session
    ? (() => {
        const entry = session.game.thumbnailUrl.replace(
          /thumbnail\.png(\?[^#]*)?/i,
          "index.html",
        );
        const hash = new URLSearchParams({ mode });
        if (roomCode) hash.set("code", roomCode);
        return `${entry}#${hash.toString()}`;
      })()
    : "";

  if (error) {
    return (
      <div className="page">
        <Panel>
          <p role="alert">{error}</p>
          <Link className="btn btn-secondary" to="/">
            Back
          </Link>
        </Panel>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page">
        <p role="status">Starting game…</p>
      </div>
    );
  }

  const sandbox = "allow-scripts allow-pointer-lock";

  return (
    <div className="play-page">
      <div className="play-toolbar">
        <Button variant="secondary" onClick={() => navigate(`/games/${session.game.slug}`)}>
          Exit
        </Button>
        <span className="play-title">{session.game.name}</span>
        <div className="play-audio" aria-label="Audio controls">
          <button
            type="button"
            className="play-audio-mute"
            aria-pressed={audioMuted}
            title={audioMuted ? "Unmute" : "Mute"}
            onClick={() => {
              const next = !audioMuted;
              setAudioMuted(next);
              pushAudioToGame({ muted: next });
            }}
          >
            {audioMuted ? "Unmute" : "Mute"}
          </button>
          <label className="play-audio-slider">
            <span>Music</span>
            <input
              type="range"
              min={0}
              max={100}
              value={musicVolume}
              aria-label="Music volume"
              onChange={(event) => {
                const value = Number(event.target.value);
                setMusicVolume(value);
                pushAudioToGame({ musicVolume: value });
              }}
            />
          </label>
          <label className="play-audio-slider">
            <span>SFX</span>
            <input
              type="range"
              min={0}
              max={100}
              value={sfxVolume}
              aria-label="Sound effects volume"
              onChange={(event) => {
                const value = Number(event.target.value);
                setSfxVolume(value);
                pushAudioToGame({ sfxVolume: value });
              }}
            />
          </label>
        </div>
        <span className="play-status" aria-live="polite">
          {status}
        </span>
      </div>
      <iframe
        ref={iframeRef}
        className="play-frame"
        title={`Play ${session.game.name}`}
        src={playUrl}
        sandbox={sandbox}
        allow="gamepad; fullscreen; autoplay"
        allowFullScreen
        onLoad={() => {
          iframeRef.current?.focus();
          try {
            iframeRef.current?.contentWindow?.focus();
          } catch {
            /* opaque sandbox — focus the frame element itself */
          }
          pushAudioToGame();
        }}
      />
    </div>
  );
}

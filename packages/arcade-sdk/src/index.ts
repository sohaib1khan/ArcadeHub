/**
 * Arcade SDK v1 — games load this from /sdk/arcade-sdk.js
 * and talk to the parent play page with window.postMessage.
 *
 * Usage in a game:
 *   const arcade = await ArcadeSDK.init();
 *   console.log(arcade.player.displayName);
 */

export type ArcadePlayerPrefs = {
  textScale: 100 | 125 | 150 | 200;
  highContrast: boolean;
  reducedMotion: boolean;
  colorblindMode: "off" | "deuteranopia" | "protanopia";
  sfxVolume: number;
  musicVolume: number;
};

export type ArcadePlayer = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  prefs: ArcadePlayerPrefs;
};

type PlatformHello = {
  type: "arcade:hello";
  requestId: string;
  player: ArcadePlayer;
  serverUrl: string;
  gameSlug: string;
};

type PlatformToken = {
  type: "arcade:game-token";
  requestId: string;
  token: string;
};

type PlatformScoreAck = {
  type: "arcade:score-ack";
  requestId: string;
  ok: boolean;
};

type PlatformPause = { type: "arcade:pause" };
type PlatformResume = { type: "arcade:resume" };
type PlatformMatchJoined = {
  type: "arcade:match-joined";
  requestId: string;
  roomId: string;
  code?: string;
};
type PlatformRoomEvent = {
  type: "arcade:room-event";
  event: string;
  payload: unknown;
};

type PlatformMessage =
  | PlatformHello
  | PlatformToken
  | PlatformScoreAck
  | PlatformPause
  | PlatformResume
  | PlatformMatchJoined
  | PlatformRoomEvent;

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
};

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class ArcadeClient {
  player: ArcadePlayer;
  serverUrl: string;
  gameSlug: string;

  #pending = new Map<string, Pending>();
  #pauseHandlers = new Set<() => void>();
  #resumeHandlers = new Set<() => void>();
  #roomHandlers = new Set<(event: string, payload: unknown) => void>();

  constructor(hello: PlatformHello) {
    this.player = hello.player;
    this.serverUrl = hello.serverUrl;
    this.gameSlug = hello.gameSlug;

    window.addEventListener("message", (event) => {
      // Parent may be a different origin; we only accept messages that look like ours.
      const data = event.data as PlatformMessage | undefined;
      if (!data || typeof data !== "object" || typeof data.type !== "string") return;
      if (!data.type.startsWith("arcade:")) return;

      if (data.type === "arcade:pause") {
        for (const handler of this.#pauseHandlers) handler();
        return;
      }
      if (data.type === "arcade:resume") {
        for (const handler of this.#resumeHandlers) handler();
        return;
      }
      if (data.type === "arcade:room-event") {
        for (const handler of this.#roomHandlers) handler(data.event, data.payload);
        return;
      }

      if ("requestId" in data && typeof data.requestId === "string") {
        const pending = this.#pending.get(data.requestId);
        if (!pending) return;
        this.#pending.delete(data.requestId);
        pending.resolve(data);
      }
    });
  }

  #ask<T>(payload: Record<string, unknown>, timeoutMs = 8000): Promise<T> {
    const requestId = makeId();
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.#pending.delete(requestId);
        reject(new Error("Arcade SDK request timed out."));
      }, timeoutMs);

      this.#pending.set(requestId, {
        resolve: (value) => {
          window.clearTimeout(timer);
          resolve(value as T);
        },
        reject: (reason) => {
          window.clearTimeout(timer);
          reject(reason);
        },
      });

      window.parent.postMessage({ ...payload, requestId }, "*");
    });
  }

  /** Short-lived JWT for Colyseus. */
  async getGameToken(): Promise<string> {
    const reply = await this.#ask<PlatformToken>({ type: "arcade:get-game-token" });
    return reply.token;
  }

  /**
   * Ask the play page to join/create a Colyseus room.
   * mode: quick | private | join
   */
  async joinMatch(opts: {
    roomName: string;
    mode: "quick" | "private" | "join";
    code?: string;
  }): Promise<{ roomId: string; code?: string }> {
    const reply = await this.#ask<PlatformMatchJoined & { error?: string }>(
      {
        type: "arcade:join-match",
        roomName: opts.roomName,
        mode: opts.mode,
        code: opts.code,
      },
      20000,
    );
    if (!reply.roomId) {
      throw new Error(reply.error || "Could not join match.");
    }
    return { roomId: reply.roomId, code: reply.code };
  }

  sendToRoom(type: string, payload: unknown = {}): void {
    window.parent.postMessage({ type: "arcade:room-send", event: type, payload }, "*");
  }

  onRoomEvent(handler: (event: string, payload: unknown) => void): () => void {
    this.#roomHandlers.add(handler);
    return () => this.#roomHandlers.delete(handler);
  }

  /** Report a single-player score. */
  async submitScore(score: number): Promise<void> {
    if (!Number.isFinite(score)) {
      throw new Error("Score must be a finite number.");
    }
    await this.#ask<PlatformScoreAck>({ type: "arcade:submit-score", score });
  }

  /** Quest Town: load missions + saved progress via the play page. */
  async getQuestBundle(): Promise<{ missions: unknown; progress: unknown }> {
    const reply = await this.#ask<{
      type: string;
      missions: unknown;
      progress: unknown;
    }>({ type: "arcade:quest-bundle" });
    return { missions: reply.missions, progress: reply.progress };
  }

  async saveQuestProgress(progress: unknown): Promise<void> {
    await this.#ask<{ type: string; ok: boolean }>({
      type: "arcade:quest-save",
      progress,
    });
  }

  /** Optional status line shown to friends. */
  setStatus(status: string): void {
    window.parent.postMessage({ type: "arcade:set-status", status: String(status).slice(0, 120) }, "*");
  }

  onPause(handler: () => void): () => void {
    this.#pauseHandlers.add(handler);
    return () => this.#pauseHandlers.delete(handler);
  }

  onResume(handler: () => void): () => void {
    this.#resumeHandlers.add(handler);
    return () => this.#resumeHandlers.delete(handler);
  }

  requestFullscreen(): void {
    window.parent.postMessage({ type: "arcade:fullscreen" }, "*");
  }

  exit(): void {
    window.parent.postMessage({ type: "arcade:exit" }, "*");
  }
}

/**
 * Handshake with the play page. Must run inside the sandboxed game iframe.
 * Retries "ready" until the parent answers — the iframe can load before React
 * attaches its message listener.
 */
export async function init(timeoutMs = 8000): Promise<ArcadeClient> {
  if (window.parent === window) {
    throw new Error("Arcade SDK must run inside the ArcadeHub play iframe.");
  }

  const requestId = makeId();
  const hello = await new Promise<PlatformHello>((resolve, reject) => {
    let settled = false;

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Arcade SDK handshake timed out. Open the game from ArcadeHub Play."));
    }, timeoutMs);

    const ping = window.setInterval(() => {
      window.parent.postMessage({ type: "arcade:ready", requestId }, "*");
    }, 250);

    function cleanup() {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.clearInterval(ping);
      window.removeEventListener("message", onMessage);
    }

    function onMessage(event: MessageEvent) {
      const data = event.data as PlatformHello | undefined;
      if (!data || data.type !== "arcade:hello" || data.requestId !== requestId) return;
      cleanup();
      resolve(data);
    }

    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "arcade:ready", requestId }, "*");
  });

  return new ArcadeClient(hello);
}

const ArcadeSDK = { init, ArcadeClient };
export default ArcadeSDK;

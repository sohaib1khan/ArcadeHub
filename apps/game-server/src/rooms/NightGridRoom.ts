import { Room, type Client } from "@colyseus/core";
import {
  NIGHT_GRID_SLUG,
  NIGHT_GRID_WORLD,
  type GameTokenPayload,
} from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";

type Facing = "up" | "down" | "left" | "right";
type Mode = "foot" | "car";

type Player = {
  sessionId: string;
  userId: string;
  displayName: string;
  x: number;
  y: number;
  facing: Facing;
  mode: Mode;
  hue: number;
  cash: number;
  heat: number;
  bubble: string | null;
  bubbleUntil: number;
};

/**
 * Shared Night Grid city — walk/drive sandbox with heat + cash sync.
 */
export class NightGridRoom extends Room {
  maxClients = 16;
  private players = new Map<string, Player>();

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    const auth = await verifyGameToken(options.token);
    if (auth.gameSlug !== NIGHT_GRID_SLUG) throw new Error("wrong game token");
    return auth;
  }

  onCreate() {
    this.setMetadata({ game: NIGHT_GRID_SLUG });
    this.autoDispose = true;

    this.onMessage(
      "move",
      (
        client: Client,
        payload: {
          x?: number;
          y?: number;
          facing?: Facing;
          mode?: Mode;
          cash?: number;
          heat?: number;
        },
      ) => {
        const p = this.players.get(client.sessionId);
        if (!p) return;
        const x = Number(payload?.x);
        const y = Number(payload?.y);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          p.x = Math.max(24, Math.min(NIGHT_GRID_WORLD.width - 24, x));
          p.y = Math.max(24, Math.min(NIGHT_GRID_WORLD.height - 24, y));
        }
        if (payload?.facing) p.facing = payload.facing;
        if (payload?.mode === "foot" || payload?.mode === "car") p.mode = payload.mode;
        if (Number.isFinite(Number(payload?.cash))) {
          p.cash = Math.max(0, Math.min(999999, Math.round(Number(payload.cash))));
        }
        if (Number.isFinite(Number(payload?.heat))) {
          p.heat = Math.max(0, Math.min(5, Math.round(Number(payload.heat))));
        }
        this.broadcastPlayers();
      },
    );

    this.onMessage("chat", (client: Client, payload: { body?: string }) => {
      const p = this.players.get(client.sessionId);
      if (!p) return;
      const body = String(payload?.body ?? "").trim().slice(0, 80);
      if (!body) return;
      p.bubble = body;
      p.bubbleUntil = Date.now() + 4000;
      this.broadcast("bubble", {
        userId: p.userId,
        displayName: p.displayName,
        body,
      });
      this.broadcastPlayers();
    });

    this.onMessage("horn", (client: Client) => {
      const p = this.players.get(client.sessionId);
      if (!p || p.mode !== "car") return;
      this.broadcast("horn", { userId: p.userId, x: p.x, y: p.y }, { except: client });
    });

    this.clock.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const p of this.players.values()) {
        if (p.bubble && p.bubbleUntil <= now) {
          p.bubble = null;
          changed = true;
        }
      }
      if (changed) this.broadcastPlayers();
    }, 500);
  }

  onJoin(client: Client, options: { x?: number; y?: number }, auth: GameTokenPayload) {
    for (const [sid, p] of this.players) {
      if (p.userId === auth.userId) {
        this.players.delete(sid);
        break;
      }
    }
    const hue = Math.floor(Math.random() * 360);
    const ox = Number(options?.x);
    const oy = Number(options?.y);
    this.players.set(client.sessionId, {
      sessionId: client.sessionId,
      userId: auth.userId,
      displayName: auth.displayName,
      x: Number.isFinite(ox) ? ox : NIGHT_GRID_WORLD.spawnX + Math.random() * 120,
      y: Number.isFinite(oy) ? oy : NIGHT_GRID_WORLD.spawnY + Math.random() * 80,
      facing: "down",
      mode: "foot",
      hue,
      cash: 0,
      heat: 0,
      bubble: null,
      bubbleUntil: 0,
    });
    this.broadcastPlayers();
  }

  async onLeave(client: Client) {
    try {
      await this.allowReconnection(client, 60);
    } catch {
      this.players.delete(client.sessionId);
      this.broadcastPlayers();
    }
  }

  private broadcastPlayers() {
    this.broadcast("players", {
      players: [...this.players.values()].map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        x: Math.round(p.x),
        y: Math.round(p.y),
        facing: p.facing,
        mode: p.mode,
        hue: p.hue,
        cash: p.cash,
        heat: p.heat,
        bubble: p.bubble,
      })),
    });
  }
}

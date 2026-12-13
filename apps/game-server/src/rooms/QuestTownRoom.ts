import { Room, type Client } from "@colyseus/core";
import { type GameTokenPayload } from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";

type Player = {
  sessionId: string;
  userId: string;
  displayName: string;
  x: number;
  y: number;
  facing: "up" | "down" | "left" | "right";
  bubble: string | null;
  bubbleUntil: number;
};

/**
 * Shared Quest Town world — up to 10 players with positions and chat bubbles.
 */
export class QuestTownRoom extends Room {
  maxClients = 10;
  private townPlayers = new Map<string, Player>();

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    const auth = await verifyGameToken(options.token);
    if (auth.gameSlug !== "quest-town") throw new Error("wrong game token");
    return auth;
  }

  onCreate() {
    this.setMetadata({ game: "quest-town" });
    this.autoDispose = true;

    this.onMessage(
      "move",
      (client: Client, payload: { x?: number; y?: number; facing?: Player["facing"] }) => {
        const p = this.townPlayers.get(client.sessionId);
        if (!p) return;
        const x = Number(payload?.x);
        const y = Number(payload?.y);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          p.x = Math.max(16, Math.min(768 - 16, x));
          p.y = Math.max(16, Math.min(576 - 16, y));
        }
        if (payload?.facing) p.facing = payload.facing;
        this.broadcastPlayers();
      },
    );

    this.onMessage("chat", (client: Client, payload: { body?: string }) => {
      const p = this.townPlayers.get(client.sessionId);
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

    this.clock.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const p of this.townPlayers.values()) {
        if (p.bubble && p.bubbleUntil <= now) {
          p.bubble = null;
          changed = true;
        }
      }
      if (changed) this.broadcastPlayers();
    }, 500);
  }

  onJoin(client: Client, options: { x?: number; y?: number }, auth: GameTokenPayload) {
    for (const [sid, p] of this.townPlayers) {
      if (p.userId === auth.userId) {
        this.townPlayers.delete(sid);
        break;
      }
    }
    this.townPlayers.set(client.sessionId, {
      sessionId: client.sessionId,
      userId: auth.userId,
      displayName: auth.displayName,
      x: Number.isFinite(Number(options?.x)) ? Number(options.x) : 120 + Math.random() * 80,
      y: Number.isFinite(Number(options?.y)) ? Number(options.y) : 140 + Math.random() * 40,
      facing: "down",
      bubble: null,
      bubbleUntil: 0,
    });
    this.broadcastPlayers();
  }

  async onLeave(client: Client) {
    try {
      await this.allowReconnection(client, 60);
    } catch {
      this.townPlayers.delete(client.sessionId);
      this.broadcastPlayers();
    }
  }

  private broadcastPlayers() {
    this.broadcast("players", {
      players: [...this.townPlayers.values()].map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        x: Math.round(p.x),
        y: Math.round(p.y),
        facing: p.facing,
        bubble: p.bubble,
      })),
    });
  }
}

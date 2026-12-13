import { Room, type Client } from "@colyseus/core";
import type { GameTokenPayload } from "@arcadehub/shared";
import { verifyGameToken } from "../auth.js";

type Presence = {
  userId: string;
  displayName: string;
  status: string;
};

/**
 * Global presence + lightweight lobby chat relay.
 * Chat history is also persisted by the API when clients POST /api/chat/lobby.
 */
export class LobbyRoom extends Room {
  maxClients = 32;
  // Named onlinePlayers — Room already has a `presence` API for pub/sub.
  private onlinePlayers = new Map<string, Presence>();

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    return verifyGameToken(options.token);
  }

  onJoin(client: Client, _options: unknown, auth: GameTokenPayload) {
    client.userData = auth;
    this.onlinePlayers.set(auth.userId, {
      userId: auth.userId,
      displayName: auth.displayName,
      status: "In lobby",
    });
    this.broadcastPresence();
    this.onMessage("status", (c: Client, payload: { status?: string }) => {
      const user = c.userData as GameTokenPayload;
      const row = this.onlinePlayers.get(user.userId);
      if (!row) return;
      row.status = String(payload?.status ?? "Online").slice(0, 120);
      this.broadcastPresence();
    });
    this.onMessage("chat", (c: Client, payload: { body?: string }) => {
      const user = c.userData as GameTokenPayload;
      const body = String(payload?.body ?? "").trim().slice(0, 500);
      if (!body) return;
      this.broadcast("chat", {
        userId: user.userId,
        displayName: user.displayName,
        body,
        createdAt: new Date().toISOString(),
      });
    });
  }

  async onLeave(client: Client) {
    const user = client.userData as GameTokenPayload | undefined;
    if (user) this.onlinePlayers.delete(user.userId);
    this.broadcastPresence();
  }

  private broadcastPresence() {
    this.broadcast("presence", { players: [...this.onlinePlayers.values()] });
  }
}

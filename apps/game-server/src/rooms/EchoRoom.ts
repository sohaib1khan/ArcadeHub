import { echoMessageSchema } from "@arcadehub/shared";
import { Room, type Client } from "@colyseus/core";
import { verifyGameToken } from "../auth.js";

/**
 * Connectivity room. Requires a game token (any slug) since Phase 6.
 */
export class EchoRoom extends Room {
  maxClients = 8;

  async onAuth(_client: Client, options: { token?: string }) {
    if (!options?.token) throw new Error("missing token");
    return verifyGameToken(options.token);
  }

  onCreate(): void {
    this.onMessage("echo", (client: Client, payload: unknown) => {
      const parsed = echoMessageSchema.safeParse(payload);
      if (!parsed.success) {
        return;
      }
      client.send("echo", { text: parsed.data.text });
    });
  }
}

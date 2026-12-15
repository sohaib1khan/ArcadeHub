import { createEndpoint, createRouter, defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import {
  CHECKERS_ROOM,
  CHESS_ROOM,
  CONNECT_FOUR_ROOM,
  ECHO_ROOM_NAME,
  LOBBY_ROOM_NAME,
  NEON_BRAWL_ROOM,
  NEST_SIEGE_ROOM,
  NIGHT_GRID_ROOM,
  QUEST_TOWN_ROOM,
  healthResponseSchema,
} from "@arcadehub/shared";
import { CheckersRoom } from "./rooms/CheckersRoom.js";
import { ChessRoom } from "./rooms/ChessRoom.js";
import { ConnectFourRoom } from "./rooms/ConnectFourRoom.js";
import { EchoRoom } from "./rooms/EchoRoom.js";
import { LobbyRoom } from "./rooms/LobbyRoom.js";
import { NeonBrawlRoom } from "./rooms/NeonBrawlRoom.js";
import { NestSiegeRoom } from "./rooms/NestSiegeRoom.js";
import { NightGridRoom } from "./rooms/NightGridRoom.js";
import { QuestTownRoom } from "./rooms/QuestTownRoom.js";

const port = readPort(process.env.PORT, 2567);

const server = defineServer({
  greet: false,
  transport: new WebSocketTransport(),
  rooms: {
    [ECHO_ROOM_NAME]: defineRoom(EchoRoom),
    [LOBBY_ROOM_NAME]: defineRoom(LobbyRoom),
    // filterBy code: private rooms match on the short invite code; quick match omits code.
    [CONNECT_FOUR_ROOM]: defineRoom(ConnectFourRoom).filterBy(["code"]),
    [CHECKERS_ROOM]: defineRoom(CheckersRoom).filterBy(["code"]),
    [CHESS_ROOM]: defineRoom(ChessRoom).filterBy(["code"]),
    [NEON_BRAWL_ROOM]: defineRoom(NeonBrawlRoom).filterBy(["code"]),
    [NEST_SIEGE_ROOM]: defineRoom(NestSiegeRoom).filterBy(["code"]),
    [QUEST_TOWN_ROOM]: defineRoom(QuestTownRoom),
    [NIGHT_GRID_ROOM]: defineRoom(NightGridRoom),
  },
  routes: createRouter({
    health: createEndpoint("/health", { method: "GET" }, async () => {
      return healthResponseSchema.parse({ status: "ok", service: "game-server" });
    }),
  }),
});

await server.listen(port, "0.0.0.0");
console.log(`game server listening on ${port}`);

function readPort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error("PORT must be a TCP port.");
  }
  return value;
}

/**
 * Join the echo room from this machine and confirm the server sends the text back.
 * Run while the game server is up: pnpm --filter @arcadehub/game-server check-echo
 */
import { ECHO_ROOM_NAME } from "@arcadehub/shared";
import { Client } from "@colyseus/sdk";

const url = process.env.GAME_SERVER_URL ?? "http://127.0.0.1:2567";
const phrase = "arcadehub-echo";

const client = new Client(url);
const room = await client.joinOrCreate(ECHO_ROOM_NAME);

try {
  const reply = await new Promise<unknown>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("echo timed out")), 5000);
    room.onMessage("echo", (message: unknown) => {
      clearTimeout(timer);
      resolve(message);
    });
    room.send("echo", { text: phrase });
  });

  if (typeof reply !== "object" || reply === null || !("text" in reply) || reply.text !== phrase) {
    throw new Error("echo reply did not match");
  }

  console.log(`echo ok via ${url}`);
} finally {
  await room.leave();
}

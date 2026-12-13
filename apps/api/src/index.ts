// This file runs top to bottom, and `await` is allowed outside a function
// because package.json says "type": "module".
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { disconnectPrisma, getPrisma } from "./prisma.js";

const config = loadConfig();

// Fail fast if Postgres is down, before we open the HTTP port.
await getPrisma().$queryRaw`SELECT 1`;

const app = await buildApp(config);

// First-party games (Snake, Brick Breaker, …) land on a fresh volume here.
const { installFirstPartyGames } = await import("./games/install-first-party.js");
await installFirstPartyGames({
  dataDir: config.dataDir,
  firstPartyDir: config.firstPartyDir,
  log: app.log,
});

const shutdown = async () => {
  await app.close();
  await disconnectPrisma();
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});

await app.listen({ port: config.port, host: "0.0.0.0" });

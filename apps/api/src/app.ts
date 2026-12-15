import { healthResponseSchema, type HealthResponse } from "@arcadehub/shared";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AppConfig } from "./config.js";
import { HttpError, isHttpError } from "./errors.js";
import { ensureGamesRoot } from "./games/store.js";
import { redactSecrets } from "./redact.js";
import { adminGameRoutes } from "./routes/admin-games.js";
import { adminInviteRoutes } from "./routes/admin-invites.js";
import { adminSettingsRoutes } from "./routes/admin-settings.js";
import { adminUserRoutes } from "./routes/admin-users.js";
import { authRoutes } from "./routes/auth.js";
import { chatRoutes } from "./routes/chat.js";
import { friendRoutes } from "./routes/friends.js";
import { gameFileRoutes } from "./routes/game-files.js";
import { publicGameRoutes } from "./routes/games.js";
import { gameTokenRoutes } from "./routes/game-tokens.js";
import { internalRoutes } from "./routes/internal.js";
import { meRoutes } from "./routes/me.js";
import { notificationRoutes } from "./routes/notifications.js";
import { questTownRoutes } from "./routes/quest-town.js";
import { sdkRoutes } from "./routes/sdk.js";
import { setupRoutes } from "./routes/setup.js";
import { signupRoutes } from "./routes/signup.js";
import { ensureSecrets } from "./secrets.js";
import { loadAuthFromRequest } from "./session.js";
import { connectSrcForGameServerUrl } from "./public-host.js";
import { getGameFilesOrigin, getGameServerUrl, isSetupComplete, setSettingsDataDir } from "./settings.js";

/** Flat CSP connect-src extras (helmet callbacks must return a single string each). */
let cachedConnectHttp = "http://127.0.0.1:2567";
let cachedConnectWs = "ws://127.0.0.1:2567";

const here = path.dirname(fileURLToPath(import.meta.url));
const builtinAvatarRoot = path.resolve(here, "../assets/avatars/builtin");

export async function buildApp(config: AppConfig) {
  try {
    await access(path.join(config.webRoot, "index.html"));
  } catch {
    throw new Error(`Web build not found at ${config.webRoot}. Build the web app or set WEB_ROOT.`);
  }

  await mkdir(path.join(config.dataDir, "avatars"), { recursive: true });
  await mkdir(path.join(config.dataDir, "email-outbox"), { recursive: true });
  await ensureGamesRoot(config.dataDir);
  setSettingsDataDir(config.dataDir);
  const secrets = await ensureSecrets(config.dataDir);

  // Helmet CSP callbacks are sync, so we keep a short-lived cache of origins.
  let cachedGameFilesOrigin = "http://127.0.0.1:3000";
  const refreshPublicOrigins = async () => {
    try {
      cachedGameFilesOrigin = await getGameFilesOrigin();
      const extras = connectSrcForGameServerUrl(await getGameServerUrl());
      cachedConnectHttp = extras[0] ?? cachedConnectHttp;
      cachedConnectWs = extras[1] ?? cachedConnectWs;
    } catch {
      // Keep the last known value.
    }
  };
  await refreshPublicOrigins();

  const app = Fastify({
    trustProxy: true,
    // Game zip uploads can be large; multipart streams them, but Fastify still needs headroom.
    bodyLimit: 220 * 1024 * 1024,
    logger: {
      redact: {
        paths: [
          "req.headers.authorization",
          "req.headers.cookie",
          "res.headers['set-cookie']",
          "password",
          "currentPassword",
          "newPassword",
          "pgpassword",
          "token",
          "apiKey",
          "resendApiKey",
        ],
        censor: "[redacted]",
      },
    },
  });

  app.setErrorHandler((error: unknown, request, reply) => {
    if (isHttpError(error)) {
      request.log.warn({ code: error.code }, redactSecrets(error.message));
      return reply.code(error.statusCode).send({
        error: error.code,
        message: error.message,
        details: error.details,
      });
    }

    const message = error instanceof Error ? error.message : "unknown error";
    request.log.error({ message: redactSecrets(message) }, "request failed");
    return reply.code(readStatusCode(error)).send({
      error: "request_failed",
      message: "Something went wrong.",
    });
  });

  // Plain HTTP / LAN must NOT send upgrade-insecure-requests or HSTS — browsers would
  // force https://192.168.x.x and the page stays blank (curl still works on http).
  // Turn both on only when COOKIE_SECURE=true (HTTPS reverse proxy).
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "blob:"],
        mediaSrc: ["'self'", "blob:"],
        fontSrc: ["'self'"],
        // Colyseus may be on :2567 (LAN IP) or a public nginx host.
        connectSrc: [
          "'self'",
          "ws:",
          "wss:",
          "http:",
          "https:",
          () => cachedConnectHttp,
          () => cachedConnectWs,
        ],
        // Game iframes: same origin + configured game-files origin.
        frameSrc: ["'self'", () => cachedGameFilesOrigin],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        // Explicit null disables Helmet's default upgrade-insecure-requests.
        upgradeInsecureRequests: config.cookieSecure ? [] : null,
      },
    },
    hsts: config.cookieSecure
      ? { maxAge: 31536000, includeSubDomains: true }
      : false,
    crossOriginEmbedderPolicy: false,
  });

  await app.register(cookie);
  // Default multipart limit stays small for avatars; game uploads raise the limit per-request.
  await app.register(multipart, {
    limits: {
      fileSize: 1024 * 1024,
      files: 1,
    },
  });
  await app.register(rateLimit, {
    global: false,
  });

  let lastOriginRefresh = 0;
  app.addHook("onRequest", async (request) => {
    request.auth = await loadAuthFromRequest(config, request);
    if (Date.now() - lastOriginRefresh > 15_000) {
      lastOriginRefresh = Date.now();
      await refreshPublicOrigins();
    }
  });

  // Block API use until setup finishes, except health and the setup endpoints.
  app.addHook("onRequest", async (request) => {
    if (!request.url.startsWith("/api/")) {
      return;
    }
    if (
      request.url.startsWith("/api/setup") ||
      request.url === "/api/health" ||
      request.url.startsWith("/health") ||
      request.url === "/api/auth/options" ||
      request.url === "/api/game-tokens/verify" ||
      request.url.startsWith("/api/internal/")
    ) {
      return;
    }
    if (!(await isSetupComplete())) {
      throw new HttpError(503, "setup_required", "Finish the setup wizard first.");
    }
  });

  app.get("/health", async (_request, reply): Promise<HealthResponse> => {
    reply.header("Cache-Control", "no-store");
    return healthResponseSchema.parse({ status: "ok", service: "api" });
  });

  app.get("/api/health", async (_request, reply): Promise<HealthResponse> => {
    reply.header("Cache-Control", "no-store");
    return healthResponseSchema.parse({ status: "ok", service: "api" });
  });

  await app.register(setupRoutes, { config });
  await app.register(authRoutes, { config });
  await app.register(signupRoutes, { config });
  await app.register(meRoutes, { config });
  await app.register(adminUserRoutes, { config });
  await app.register(adminSettingsRoutes, { config });
  await app.register(adminInviteRoutes);
  await app.register(adminGameRoutes, { config });
  await app.register(publicGameRoutes, { config });
  await app.register(gameTokenRoutes, { config });
  await app.register(internalRoutes, { config });
  await app.register(friendRoutes);
  await app.register(notificationRoutes);
  await app.register(chatRoutes);
  await app.register(questTownRoutes, { config });
  await app.register(gameFileRoutes, { config });
  await app.register(sdkRoutes);

  await app.register(fastifyStatic, {
    root: builtinAvatarRoot,
    prefix: "/avatars/builtin/",
    decorateReply: false,
  });

  await app.register(fastifyStatic, {
    root: path.join(config.dataDir, "avatars"),
    prefix: "/api/avatars/",
    decorateReply: false,
    // Directory may be empty on first boot; Fastify still serves files when they appear.
  });

  await app.register(fastifyStatic, {
    root: config.webRoot,
    prefix: "/",
    index: ["index.html"],
    wildcard: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith(`${path.sep}index.html`)) {
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  });

  app.setNotFoundHandler((request, reply) => {
    const wantsHtml = request.headers.accept?.includes("text/html") ?? false;
    if (
      request.method === "GET" &&
      wantsHtml &&
      !request.url.startsWith("/api/") &&
      !request.url.startsWith("/game-files/") &&
      !request.url.startsWith("/sdk/")
    ) {
      reply.type("text/html; charset=utf-8");
      return reply.sendFile("index.html", config.webRoot);
    }
    return reply.code(404).send({ error: "not_found", message: "Not found." });
  });

  if (secrets.created.length > 0) {
    app.log.info({ created: secrets.created }, "generated new secret files");
  } else {
    app.log.info("secret files already present");
  }
  app.log.info("database connection ready");

  return app;
}

function readStatusCode(error: unknown): number {
  if (typeof error !== "object" || error === null || !("statusCode" in error)) {
    return 500;
  }
  const statusCode = error.statusCode;
  if (typeof statusCode !== "number" || statusCode < 400 || statusCode > 599) {
    return 500;
  }
  return statusCode;
}

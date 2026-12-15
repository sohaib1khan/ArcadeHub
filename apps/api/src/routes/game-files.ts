import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { createReadStream } from "node:fs";
import { access, stat } from "node:fs/promises";
import path from "node:path";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import { mimeForGameFile } from "../games/allowed.js";
import { versionDir } from "../games/store.js";
import { getPrisma } from "../prisma.js";
import { browserProto, isLoopbackHostname } from "../public-host.js";
import { getGameFilesOrigin } from "../settings.js";

/**
 * CSP origin for sandboxed game iframes (opaque origin → cannot use 'self').
 * Prefer the browser Host (LAN IP / nginx) when Admin still has 127.0.0.1 saved.
 */
async function gameFilesCspOrigin(request: FastifyRequest): Promise<string> {
  const configured = (await getGameFilesOrigin()).replace(/\/$/, "");
  try {
    const url = new URL(configured);
    if (!isLoopbackHostname(url.hostname)) return configured;
  } catch {
    /* fall through */
  }
  const host = String(request.headers["x-forwarded-host"] || request.headers.host || "")
    .split(",")[0]
    ?.trim();
  if (host) return `${browserProto(request, "http")}://${host}`;
  return configured || "http://127.0.0.1:3000";
}

/**
 * Serve extracted game packages.
 * Path shape: /game-files/:slug/:version/*
 */
export const gameFileRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.get("/game-files/:slug/:version/*", async (request, reply) => {
    const params = request.params as { slug: string; version: string; "*": string };
    const slug = params.slug;
    const version = params.version;
    const relative = (params["*"] || "index.html").replace(/^\/+/, "");

    if (relative.includes("..") || path.isAbsolute(relative)) {
      throw new HttpError(400, "bad_path", "Invalid game file path.");
    }

    // Disabled games still serve files so admins can preview before enabling.
    const game = await getPrisma().game.findFirst({
      where: { slug, archived: false },
      include: { versions: true },
    });
    if (!game) {
      throw new HttpError(404, "not_found", "Game not found.");
    }
    const hasVersion = game.versions.some((v) => v.version === version);
    if (!hasVersion) {
      throw new HttpError(404, "not_found", "Game version not found.");
    }

    const root = versionDir(config.dataDir, slug, version);
    const absolute = path.resolve(root, relative);
    if (!absolute.startsWith(path.resolve(root) + path.sep) && absolute !== path.resolve(root)) {
      throw new HttpError(400, "bad_path", "Invalid game file path.");
    }

    try {
      await access(absolute);
      const info = await stat(absolute);
      if (!info.isFile()) {
        throw new HttpError(404, "not_found", "Not found.");
      }
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(404, "not_found", "Not found.");
    }

    const manifest = game.manifestJson as { crossOriginIsolated?: boolean };
    if (manifest.crossOriginIsolated) {
      // Optional Godot multithreaded / SharedArrayBuffer path.
      // Prefer single-threaded Godot exports when possible (see README).
      reply.header("Cross-Origin-Opener-Policy", "same-origin");
      reply.header("Cross-Origin-Embedder-Policy", "require-corp");
    }

    // Sandboxed iframes without allow-same-origin get an opaque origin, so CSP
    // 'self' would block scripts/assets from this host. Pin the browser-facing origin.
    const origin = await gameFilesCspOrigin(request);
    const connectExtra = game.customServerUrl
      ? ` ${game.customServerUrl} ${game.customServerUrl.replace(/^http/, "ws")}`
      : "";
    reply.header(
      "Content-Security-Policy",
      [
        `default-src ${origin} 'unsafe-inline' data: blob:`,
        `script-src ${origin} 'unsafe-inline' 'wasm-unsafe-eval'`,
        `style-src ${origin} 'unsafe-inline'`,
        `img-src ${origin} data: blob:`,
        `media-src ${origin} blob:`,
        `font-src ${origin} data:`,
        `connect-src ${origin} ws: wss: http: https:${connectExtra}`,
        "object-src 'none'",
        "base-uri 'none'",
      ].join("; "),
    );

    // Opaque sandboxed iframes are cross-origin; helmet's default CORP:same-origin
    // would block scripts/assets from loading inside the player.
    reply.header("Cross-Origin-Resource-Policy", "cross-origin");
    reply.header("Cache-Control", "public, max-age=300");
    reply.header("X-Content-Type-Options", "nosniff");
    reply.type(mimeForGameFile(absolute));
    return reply.send(createReadStream(absolute));
  });
};

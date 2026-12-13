import type { FastifyPluginAsync } from "fastify";
import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { HttpError } from "../errors.js";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

function resolveSdkPath(): string {
  // Prefer the packaged single-file build from @arcadehub/arcade-sdk.
  try {
    return require.resolve("@arcadehub/arcade-sdk/arcade-sdk.js");
  } catch {
    return path.resolve(here, "../../../../packages/arcade-sdk/dist/arcade-sdk.js");
  }
}

function resolveAssetSdk(name: string): string {
  return path.resolve(here, `../../assets/sdk/${name}`);
}

async function sendJs(reply: { header: Function; type: Function; send: Function }, filePath: string) {
  try {
    await access(filePath);
  } catch {
    throw new HttpError(500, "sdk_missing", `SDK asset missing: ${path.basename(filePath)}`);
  }
  // Must be loadable from the opaque-origin game iframe (sandbox without same-origin).
  reply.header("Cross-Origin-Resource-Policy", "cross-origin");
  reply.header("Cache-Control", "public, max-age=60");
  reply.type("text/javascript; charset=utf-8");
  return reply.send(createReadStream(filePath));
}

export const sdkRoutes: FastifyPluginAsync = async (app) => {
  app.get("/sdk/arcade-sdk.js", async (_request, reply) => {
    return sendJs(reply, resolveSdkPath());
  });

  app.get("/sdk/three.min.js", async (_request, reply) => {
    return sendJs(reply, resolveAssetSdk("three.min.js"));
  });

  app.get("/sdk/board3d.js", async (_request, reply) => {
    return sendJs(reply, resolveAssetSdk("board3d.js"));
  });

  app.get("/sdk/arcade-audio.js", async (_request, reply) => {
    return sendJs(reply, resolveAssetSdk("arcade-audio.js"));
  });
};

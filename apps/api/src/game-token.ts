import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gameTokenPayloadSchema, type GameTokenPayload } from "@arcadehub/shared";

const TTL_MS = 5 * 60 * 1000;

function b64url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64url");
}

function fromB64url(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

async function loadKey(dataDir: string): Promise<Buffer> {
  return readFile(path.join(dataDir, "secrets", "game-token.key"));
}

/** Compact HMAC "JWT-like" token: header.body.sig (HS256). */
export async function signGameToken(
  dataDir: string,
  payload: Omit<GameTokenPayload, "exp">,
): Promise<string> {
  const key = await loadKey(dataDir);
  const body = {
    ...payload,
    exp: Math.floor((Date.now() + TTL_MS) / 1000),
  };
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const mid = b64url(JSON.stringify(body));
  const data = `${header}.${mid}`;
  const sig = createHmac("sha256", key).update(data).digest();
  return `${data}.${b64url(sig)}`;
}

export async function verifyGameToken(dataDir: string, token: string): Promise<GameTokenPayload> {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("invalid token");
  }
  const [header, mid, sig] = parts as [string, string, string];
  const key = await loadKey(dataDir);
  const data = `${header}.${mid}`;
  const expected = createHmac("sha256", key).update(data).digest();
  const actual = fromB64url(sig);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error("bad signature");
  }
  const payload = gameTokenPayloadSchema.parse(JSON.parse(fromB64url(mid).toString("utf8")));
  if (payload.exp * 1000 < Date.now()) {
    throw new Error("expired");
  }
  return payload;
}

export async function readInternalKey(dataDir: string): Promise<string> {
  const buf = await readFile(path.join(dataDir, "secrets", "internal.key"));
  return buf.toString("base64url");
}

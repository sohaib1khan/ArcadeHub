import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gameTokenPayloadSchema, type GameTokenPayload } from "@arcadehub/shared";

function secretsDir(): string {
  return process.env.SECRETS_DIR ?? "/data/secrets";
}

function fromB64url(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

export async function verifyGameToken(token: string): Promise<GameTokenPayload> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("invalid token");
  const [header, mid, sig] = parts as [string, string, string];
  const key = await readFile(path.join(secretsDir(), "game-token.key"));
  const data = `${header}.${mid}`;
  const expected = createHmac("sha256", key).update(data).digest();
  const actual = fromB64url(sig);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error("bad signature");
  }
  const payload = gameTokenPayloadSchema.parse(JSON.parse(fromB64url(mid).toString("utf8")));
  if (payload.exp * 1000 < Date.now()) throw new Error("expired");
  return payload;
}

export async function internalKeyHeader(): Promise<string> {
  const buf = await readFile(path.join(secretsDir(), "internal.key"));
  return buf.toString("base64url");
}

export function internalApiUrl(): string {
  return process.env.INTERNAL_API_URL ?? "http://app:3000";
}

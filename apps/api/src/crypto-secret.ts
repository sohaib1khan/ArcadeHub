import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const PREFIX = "enc:v1:";

/**
 * Encrypt a setting value with AES-256-GCM using /data/secrets/master.key.
 * Format: enc:v1:<iv>:<tag>:<ciphertext> (all base64url).
 */
export async function encryptSecret(dataDir: string, plaintext: string): Promise<string> {
  const key = await readMasterKey(dataDir);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    PREFIX.slice(0, -1),
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export async function decryptSecret(dataDir: string, payload: string): Promise<string> {
  if (!payload.startsWith(PREFIX)) {
    // Legacy plain values should not exist for secrets, but fail clearly.
    throw new Error("Secret value is not in the expected encrypted format.");
  }
  const parts = payload.split(":");
  // enc , v1 , iv , tag , ciphertext
  if (parts.length !== 5) {
    throw new Error("Secret value is corrupt.");
  }
  const iv = Buffer.from(parts[2] ?? "", "base64url");
  const tag = Buffer.from(parts[3] ?? "", "base64url");
  const ciphertext = Buffer.from(parts[4] ?? "", "base64url");
  const key = await readMasterKey(dataDir);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

export function isEncryptedSecret(value: string): boolean {
  return value.startsWith(PREFIX);
}

async function readMasterKey(dataDir: string): Promise<Buffer> {
  const keyPath = path.join(dataDir, "secrets", "master.key");
  const key = await readFile(keyPath);
  if (key.length !== 32) {
    throw new Error("master.key must be exactly 32 bytes.");
  }
  return key;
}

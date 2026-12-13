import { randomBytes } from "node:crypto";
import { access, chmod, mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

/** Raw key files written on first boot. Each one is 32 random bytes, mode 600. */
export const SECRET_FILES = ["master.key", "game-token.key", "internal.key"] as const;

export type SecretFileName = (typeof SECRET_FILES)[number];

const KEY_BYTES = 32;

export type EnsureSecretsResult = {
  created: SecretFileName[];
};

/**
 * Create the three signing keys if they are missing.
 * Existing keys are left byte-for-byte alone. A wrong-sized file is an error,
 * because overwriting it would throw away a key the owner might still need.
 */
export async function ensureSecrets(dataDir: string): Promise<EnsureSecretsResult> {
  const dir = path.join(dataDir, "secrets");
  await mkdir(dir, { recursive: true });
  await chmod(dir, 0o700);

  const created: SecretFileName[] = [];

  for (const name of SECRET_FILES) {
    const filePath = path.join(dir, name);
    let exists = true;
    try {
      await access(filePath);
    } catch {
      exists = false;
    }

    if (!exists) {
      // mode is set here as well as below, in case chmod is interrupted.
      await writeFile(filePath, randomBytes(KEY_BYTES), { mode: 0o600 });
      created.push(name);
    }

    await chmod(filePath, 0o600);

    const info = await stat(filePath);
    if (info.size !== KEY_BYTES) {
      throw new Error(
        `${name} is ${info.size} bytes; expected ${KEY_BYTES}. The file was not overwritten.`,
      );
    }
  }

  return { created };
}

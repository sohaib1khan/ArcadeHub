import argon2 from "argon2";

/**
 * Hash a password with argon2id.
 * The memory and time costs are set for a small private arcade, not a public mega-site.
 */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    // A corrupt hash must not crash login. Treat it as a failed check.
    return false;
  }
}

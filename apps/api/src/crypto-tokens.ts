import { createHash, randomBytes } from "node:crypto";

/** Random URL-safe token for session cookies and CSRF. */
export function createToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Hash a token before storing it. The raw value only lives in the cookie. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

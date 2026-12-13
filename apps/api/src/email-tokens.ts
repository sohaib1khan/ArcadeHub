import type { EmailTokenType } from "@prisma/client";
import { createToken, hashToken } from "./crypto-tokens.js";
import { HttpError } from "./errors.js";
import { getPrisma } from "./prisma.js";

const VERIFY_TTL_MS = 1000 * 60 * 60 * 24;
const RESET_TTL_MS = 1000 * 60 * 60;

export async function issueEmailToken(
  userId: string,
  type: EmailTokenType,
): Promise<{ rawToken: string; expiresAt: Date }> {
  // Invalidate unused tokens of the same type so only the latest link works.
  await getPrisma().emailToken.updateMany({
    where: { userId, type, usedAt: null },
    data: { usedAt: new Date() },
  });

  const rawToken = createToken(32);
  const expiresAt = new Date(Date.now() + (type === "verify" ? VERIFY_TTL_MS : RESET_TTL_MS));
  await getPrisma().emailToken.create({
    data: {
      userId,
      type,
      tokenHash: hashToken(rawToken),
      expiresAt,
    },
  });
  return { rawToken, expiresAt };
}

export async function consumeEmailToken(rawToken: string, type: EmailTokenType): Promise<string> {
  const token = await getPrisma().emailToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
  });
  if (!token || token.type !== type) {
    throw new HttpError(400, "invalid_token", "This link is invalid or has expired.");
  }
  if (token.usedAt) {
    throw new HttpError(400, "invalid_token", "This link was already used.");
  }
  if (token.expiresAt.getTime() <= Date.now()) {
    throw new HttpError(400, "invalid_token", "This link is invalid or has expired.");
  }

  await getPrisma().emailToken.update({
    where: { id: token.id },
    data: { usedAt: new Date() },
  });
  return token.userId;
}

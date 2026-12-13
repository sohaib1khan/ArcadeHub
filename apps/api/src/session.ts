import type { FastifyReply, FastifyRequest } from "fastify";
import type { AppConfig } from "./config.js";
import { createToken, hashToken } from "./crypto-tokens.js";
import { HttpError } from "./errors.js";
import { getPrisma } from "./prisma.js";
import { findUserById, toPublicUser, type UserWithPrefs } from "./users.js";

export type AuthContext = {
  sessionId: string;
  csrfToken: string;
  user: UserWithPrefs;
};

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

export async function createSession(
  config: AppConfig,
  reply: FastifyReply,
  user: UserWithPrefs,
  request: FastifyRequest,
): Promise<{ csrfToken: string }> {
  const rawToken = createToken(32);
  const csrfToken = createToken(24);
  const expiresAt = new Date(Date.now() + config.sessionTtlMs);

  await getPrisma().session.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(rawToken),
      csrfToken,
      expiresAt,
      userAgent: request.headers["user-agent"]?.slice(0, 300) ?? null,
      ip: request.ip,
    },
  });

  reply.setCookie(config.sessionCookieName, rawToken, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    expires: expiresAt,
  });

  return { csrfToken };
}

export async function destroySession(
  config: AppConfig,
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const rawToken = request.cookies[config.sessionCookieName];
  if (rawToken) {
    await getPrisma().session.deleteMany({
      where: { tokenHash: hashToken(rawToken) },
    });
  }
  reply.clearCookie(config.sessionCookieName, { path: "/" });
}

export async function destroyAllSessionsForUser(userId: string): Promise<void> {
  await getPrisma().session.deleteMany({ where: { userId } });
}

export async function loadAuthFromRequest(
  config: AppConfig,
  request: FastifyRequest,
): Promise<AuthContext | undefined> {
  const rawToken = request.cookies[config.sessionCookieName];
  if (!rawToken) {
    return undefined;
  }

  const session = await getPrisma().session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
  });
  if (!session) {
    return undefined;
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    await getPrisma()
      .session.delete({ where: { id: session.id } })
      .catch(() => undefined);
    return undefined;
  }

  const user = await findUserById(session.userId);
  if (!user || user.status === "disabled") {
    await getPrisma()
      .session.delete({ where: { id: session.id } })
      .catch(() => undefined);
    return undefined;
  }

  return {
    sessionId: session.id,
    csrfToken: session.csrfToken,
    user,
  };
}

export function requireAuth(request: FastifyRequest): AuthContext {
  if (!request.auth) {
    throw new HttpError(401, "unauthorized", "Sign in to continue.");
  }
  return request.auth;
}

export function requireActiveUser(request: FastifyRequest): AuthContext {
  const auth = requireAuth(request);
  if (auth.user.status !== "active") {
    throw new HttpError(403, "inactive", "This account cannot use the arcade yet.");
  }
  return auth;
}

export function requireAdmin(request: FastifyRequest): AuthContext {
  const auth = requireActiveUser(request);
  if (auth.user.role !== "admin") {
    throw new HttpError(403, "forbidden", "Admin access is required.");
  }
  return auth;
}

export function requireCsrf(request: FastifyRequest): void {
  const auth = requireAuth(request);
  const header = request.headers["x-csrf-token"];
  const token = Array.isArray(header) ? header[0] : header;
  if (!token || token !== auth.csrfToken) {
    throw new HttpError(
      403,
      "csrf",
      "Missing or invalid CSRF token. Refresh the page and try again.",
    );
  }
}

export function sessionPayload(auth: AuthContext) {
  return {
    user: toPublicUser(auth.user),
    csrfToken: auth.csrfToken,
  };
}

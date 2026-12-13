import path from "node:path";

/**
 * Read settings from the environment.
 * The Postgres password can contain symbols, so we prefer separate PG* fields
 * and only build DATABASE_URL when Prisma needs it.
 */
export type AppConfig = {
  port: number;
  dataDir: string;
  webRoot: string;
  /** Bundled first-party game zips (installed on boot if missing). */
  firstPartyDir: string;
  nodeEnv: string;
  isProduction: boolean;
  databaseUrl: string;
  sessionCookieName: string;
  sessionTtlMs: number;
  cookieSecure: boolean;
};

export function loadConfig(): AppConfig {
  const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  const webRoot = process.env.WEB_ROOT ?? path.join(process.cwd(), "web");
  const nodeEnv = process.env.NODE_ENV ?? "development";
  const isProduction = nodeEnv === "production";
  const port = readPort(process.env.PORT, 3000);

  const databaseUrl = buildDatabaseUrl();
  if (isProduction && !databaseUrl) {
    throw new Error("Database settings are required in production.");
  }
  if (!databaseUrl) {
    throw new Error(
      "Database settings are incomplete. Set DATABASE_URL, or PGHOST, PGUSER, PGPASSWORD, and PGDATABASE.",
    );
  }

  // Secure cookies when the site is behind HTTPS, or when COOKIE_SECURE=true.
  // Local docker over plain http needs Secure=false or the browser drops the cookie.
  const cookieSecure =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.COOKIE_SECURE !== "false" && isProduction && process.env.PUBLIC_HTTPS === "true");

  return {
    port,
    dataDir,
    webRoot,
    firstPartyDir: process.env.FIRST_PARTY_DIR ?? path.join(path.dirname(webRoot), "first-party"),
    nodeEnv,
    isProduction,
    databaseUrl,
    sessionCookieName: "arcade_session",
    sessionTtlMs: 1000 * 60 * 60 * 24 * 14,
    cookieSecure,
  };
}

export function buildDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const host = process.env.PGHOST;
  const user = process.env.PGUSER;
  const password = process.env.PGPASSWORD;
  const database = process.env.PGDATABASE;
  if (!host || !user || password === undefined || password === "" || !database) {
    return undefined;
  }

  const port = process.env.PGPORT ?? "5432";
  const encodedUser = encodeURIComponent(user);
  const encodedPassword = encodeURIComponent(password);
  return `postgresql://${encodedUser}:${encodedPassword}@${host}:${port}/${database}`;
}

function readPort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error("PORT must be a TCP port.");
  }
  return value;
}

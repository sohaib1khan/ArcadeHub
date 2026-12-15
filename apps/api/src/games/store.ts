import {
  type AdminGame,
  type GameManifest,
  type PublicGame,
  type UpdateGameRequest,
} from "@arcadehub/shared";
import type { Game, GameVersion, Prisma } from "@prisma/client";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import type AdmZip from "adm-zip";
import { isLoopbackHostname } from "../public-host.js";
import { getPrisma } from "../prisma.js";
import { getGameFilesOrigin, getSiteName, isPublicDemoEnabled } from "../settings.js";

const MAX_VERSIONS = 3;

/**
 * Build the asset base for a game version.
 * Loopback origins become relative `/game-files/...` so LAN IP browsing
 * (http://192.168.x.x:3000) is not stuck with http://127.0.0.1 thumbnails
 * that CSP img-src 'self' blocks.
 */
export function gameFilesBaseUrl(origin: string, slug: string, version: string): string {
  const pathPart = `/game-files/${slug}/${version}`;
  const trimmed = (origin || "").replace(/\/$/, "");
  if (!trimmed) return pathPart;
  try {
    const url = new URL(trimmed);
    if (isLoopbackHostname(url.hostname)) return pathPart;
    return `${trimmed}${pathPart}`;
  } catch {
    return pathPart;
  }
}

export function gamesRoot(dataDir: string): string {
  return path.join(dataDir, "games");
}

export function versionDir(dataDir: string, slug: string, version: string): string {
  return path.join(gamesRoot(dataDir), slug, version);
}

export async function ensureGamesRoot(dataDir: string): Promise<void> {
  await mkdir(gamesRoot(dataDir), { recursive: true });
}

export async function extractGameZip(
  dataDir: string,
  slug: string,
  version: string,
  zip: AdmZip,
): Promise<string> {
  const target = versionDir(dataDir, slug, version);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  // extractAllTo is safe here because validateGameZip already rejected slip/symlinks.
  zip.extractAllTo(target, true);
  return target;
}

type GameWithVersions = Game & { versions: GameVersion[] };

function asManifest(value: Prisma.JsonValue): GameManifest {
  return value as unknown as GameManifest;
}

export function toPublicGame(
  game: Game,
  origin: string,
  demoName: string | null = null,
): PublicGame {
  const manifest = asManifest(game.manifestJson);
  const base = gameFilesBaseUrl(origin, game.slug, game.activeVersion);
  return {
    id: game.id,
    slug: game.slug,
    name: game.name,
    description: manifest.description,
    category: manifest.category,
    version: game.activeVersion,
    enabled: game.enabled,
    featured: game.featured,
    sortOrder: game.sortOrder,
    players: manifest.players,
    multiplayer: manifest.multiplayer,
    supportsTouch: manifest.supportsTouch,
    orientation: manifest.orientation,
    controls: manifest.controls,
    hasAI: manifest.hasAI,
    // Query bump when art changes so browsers don't keep flat-color stubs.
    thumbnailUrl: `${base}/thumbnail.png?v=art4`,
    demoUrl: demoName ? `${base}/${demoName}` : null,
    playPath: `/play/${game.slug}`,
    howTo: manifest.howTo ?? null,
    resources: manifest.resources ?? [],
  };
}

export function toAdminGame(game: GameWithVersions, origin: string, demoName: string | null = null): AdminGame {
  const publicGame = toPublicGame(game, origin, demoName);
  return {
    ...publicGame,
    archived: game.archived,
    activeVersion: game.activeVersion,
    versions: game.versions
      .slice()
      .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
      .map((version) => ({
        version: version.version,
        uploadedAt: version.uploadedAt.toISOString(),
        uploadedBy: version.uploadedBy,
        active: version.version === game.activeVersion,
      })),
    customServerUrl: game.customServerUrl,
    createdAt: game.createdAt.toISOString(),
    updatedAt: game.updatedAt.toISOString(),
  };
}

export async function listPublicGames(dataDir: string) {
  const origin = await getGameFilesOrigin();
  const publicDemo = await isPublicDemoEnabled();
  const siteName = await getSiteName();
  const games = await getPrisma().game.findMany({
    where: { archived: false, enabled: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });

  const mapped = await Promise.all(
    games.map(async (game) => {
      const demo = await findDemoName(dataDir, game.slug, game.activeVersion);
      return toPublicGame(game, origin, demo);
    }),
  );

  const featured = mapped.find((game) => game.featured) ?? mapped[0] ?? null;
  return { games: mapped, featured, publicDemo, siteName };
}

export async function getPublicGameBySlug(dataDir: string, slug: string) {
  const game = await getPrisma().game.findFirst({
    where: { slug, archived: false, enabled: true },
  });
  if (!game) return null;
  const origin = await getGameFilesOrigin();
  const demo = await findDemoName(dataDir, game.slug, game.activeVersion);
  return toPublicGame(game, origin, demo);
}

export async function listAdminGames(dataDir: string) {
  const origin = await getGameFilesOrigin();
  const games = await getPrisma().game.findMany({
    where: { archived: false },
    include: { versions: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return Promise.all(
    games.map(async (game) => {
      const demo = await findDemoName(dataDir, game.slug, game.activeVersion);
      return toAdminGame(game, origin, demo);
    }),
  );
}

export async function getAdminGame(dataDir: string, id: string) {
  const game = await getPrisma().game.findFirst({
    where: { id, archived: false },
    include: { versions: true },
  });
  if (!game) return null;
  const origin = await getGameFilesOrigin();
  const demo = await findDemoName(dataDir, game.slug, game.activeVersion);
  return toAdminGame(game, origin, demo);
}

async function findDemoName(dataDir: string, slug: string, version: string): Promise<string | null> {
  const { access } = await import("node:fs/promises");
  const base = versionDir(dataDir, slug, version);
  for (const name of ["demo.webm", "demo.mp4"] as const) {
    try {
      await access(path.join(base, name));
      return name;
    } catch {
      // try next
    }
  }
  return null;
}

export async function installGameVersion(opts: {
  dataDir: string;
  manifest: GameManifest;
  zip: AdmZip;
  uploadedBy: string;
}): Promise<AdminGame> {
  const { dataDir, manifest, zip, uploadedBy } = opts;
  const extractedPath = await extractGameZip(dataDir, manifest.slug, manifest.version, zip);
  const prisma = getPrisma();

  const existing = await prisma.game.findUnique({
    where: { slug: manifest.slug },
    include: { versions: true },
  });

  if (existing?.archived) {
    // Revive an archived slug by replacing metadata and adding a version.
  }

  let gameId: string;
  if (!existing) {
    const created = await prisma.game.create({
      data: {
        slug: manifest.slug,
        name: manifest.name,
        category: manifest.category,
        manifestJson: manifest as unknown as Prisma.InputJsonValue,
        activeVersion: manifest.version,
        enabled: true,
        featured: false,
        sortOrder: (await prisma.game.count({ where: { archived: false } })) + 1,
        archived: false,
        versions: {
          create: {
            version: manifest.version,
            path: extractedPath,
            uploadedBy,
          },
        },
      },
      include: { versions: true },
    });
    return (await getAdminGame(dataDir, created.id))!;
  }

  gameId = existing.id;
  const sameVersion = existing.versions.find((v) => v.version === manifest.version);
  if (sameVersion) {
    await prisma.gameVersion.update({
      where: { id: sameVersion.id },
      data: { path: extractedPath, uploadedBy, uploadedAt: new Date() },
    });
  } else {
    await prisma.gameVersion.create({
      data: {
        gameId,
        version: manifest.version,
        path: extractedPath,
        uploadedBy,
      },
    });
  }

  await prisma.game.update({
    where: { id: gameId },
    data: {
      name: manifest.name,
      category: manifest.category,
      manifestJson: manifest as unknown as Prisma.InputJsonValue,
      activeVersion: manifest.version,
      archived: false,
    },
  });

  await pruneOldVersions(dataDir, gameId);
  return (await getAdminGame(dataDir, gameId))!;
}

async function pruneOldVersions(dataDir: string, gameId: string): Promise<void> {
  const prisma = getPrisma();
  const game = await prisma.game.findUniqueOrThrow({
    where: { id: gameId },
    include: { versions: true },
  });
  const ordered = game.versions.slice().sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
  const keep = new Set(ordered.slice(0, MAX_VERSIONS).map((v) => v.id));
  // Always keep the active version even if somehow outside the newest 3.
  const active = ordered.find((v) => v.version === game.activeVersion);
  if (active) keep.add(active.id);

  for (const version of ordered) {
    if (keep.has(version.id)) continue;
    await rm(version.path, { recursive: true, force: true }).catch(() => undefined);
    await prisma.gameVersion.delete({ where: { id: version.id } });
  }
}

export async function updateGame(
  dataDir: string,
  id: string,
  input: UpdateGameRequest,
): Promise<AdminGame | null> {
  const existing = await getPrisma().game.findFirst({ where: { id, archived: false } });
  if (!existing) return null;

  await getPrisma().game.update({
    where: { id },
    data: {
      name: input.name,
      enabled: input.enabled,
      featured: input.featured,
      sortOrder: input.sortOrder,
      customServerUrl: input.customServerUrl === undefined ? undefined : input.customServerUrl,
      manifestJson:
        input.name !== undefined || input.description !== undefined
          ? ({
              ...(asManifest(existing.manifestJson) as object),
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(input.description !== undefined ? { description: input.description } : {}),
            } as Prisma.InputJsonValue)
          : undefined,
    },
  });

  return getAdminGame(dataDir, id);
}

export async function rollbackGame(
  dataDir: string,
  id: string,
  version: string,
): Promise<AdminGame | null> {
  const game = await getPrisma().game.findFirst({
    where: { id, archived: false },
    include: { versions: true },
  });
  if (!game) return null;
  const target = game.versions.find((v) => v.version === version);
  if (!target) return null;

  // Re-read manifest from the version folder so display info matches that build.
  const { readFile } = await import("node:fs/promises");
  const raw = await readFile(path.join(target.path, "manifest.json"), "utf8");
  const manifest = JSON.parse(raw) as GameManifest;

  await getPrisma().game.update({
    where: { id },
    data: {
      activeVersion: version,
      name: manifest.name,
      category: manifest.category,
      manifestJson: manifest as unknown as Prisma.InputJsonValue,
    },
  });

  return getAdminGame(dataDir, id);
}

export async function archiveGame(dataDir: string, id: string): Promise<boolean> {
  const game = await getPrisma().game.findFirst({
    where: { id, archived: false },
    include: { versions: true },
  });
  if (!game) return false;

  for (const version of game.versions) {
    await rm(version.path, { recursive: true, force: true }).catch(() => undefined);
  }
  await rm(path.join(gamesRoot(dataDir), game.slug), { recursive: true, force: true }).catch(
    () => undefined,
  );

  await getPrisma().gameVersion.deleteMany({ where: { gameId: id } });
  await getPrisma().game.update({
    where: { id },
    data: { archived: true, enabled: false, featured: false },
  });
  return true;
}

export async function reorderGames(orderedIds: string[]): Promise<void> {
  const prisma = getPrisma();
  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.game.updateMany({
        where: { id, archived: false },
        data: { sortOrder: index + 1 },
      }),
    ),
  );
}

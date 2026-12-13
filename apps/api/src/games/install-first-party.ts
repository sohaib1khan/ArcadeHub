import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyBaseLogger } from "fastify";
import { getPrisma } from "../prisma.js";
import { installGameVersion } from "./store.js";
import { validateGameZip } from "./validate-zip.js";

/**
 * Install bundled first-party game zips from FIRST_PARTY_DIR (default /app/first-party).
 * Skips slugs that already exist so an admin delete/disable is not undone on reboot.
 */
export async function installFirstPartyGames(opts: {
  dataDir: string;
  firstPartyDir: string;
  log: FastifyBaseLogger;
}): Promise<void> {
  const { dataDir, firstPartyDir, log } = opts;
  let files: string[];
  try {
    files = (await readdir(firstPartyDir)).filter((name) => name.endsWith(".zip")).sort();
  } catch {
    log.info({ firstPartyDir }, "no first-party games directory");
    return;
  }

  if (files.length === 0) {
    log.info("no first-party game zips found");
    return;
  }

  for (const file of files) {
    const zipPath = path.join(firstPartyDir, file);
    try {
      const buffer = await readFile(zipPath);
      const validated = validateGameZip(buffer);
      if (!validated.report.ok || !validated.manifest) {
        log.warn({ file, errors: validated.report.errors }, "first-party zip failed validation");
        continue;
      }

      const existing = await getPrisma().game.findUnique({
        where: { slug: validated.manifest.slug },
      });
      // Respect admin archive/delete. Upgrade in place when the bundled version changes.
      if (existing?.archived) {
        log.info({ slug: validated.manifest.slug }, "first-party game archived — skip");
        continue;
      }
      if (existing && existing.activeVersion === validated.manifest.version) {
        log.info({ slug: validated.manifest.slug }, "first-party game already installed");
        continue;
      }

      const game = await installGameVersion({
        dataDir,
        manifest: validated.manifest,
        zip: validated.zip,
        uploadedBy: "first-party",
      });
      log.info(
        {
          slug: game.slug,
          version: game.activeVersion,
          file,
          upgraded: Boolean(existing),
        },
        existing ? "upgraded first-party game" : "installed first-party game",
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      log.error({ file, message }, "first-party install failed");
    }
  }

  // Hide legacy SDK samples from the public arcade (keep files for admin if needed).
  const hideSlugs = ["hello-game", "godot-hello"];
  for (const slug of hideSlugs) {
    try {
      const updated = await getPrisma().game.updateMany({
        where: { slug, archived: false },
        data: { archived: true, enabled: false },
      });
      if (updated.count > 0) {
        log.info({ slug }, "archived sample game from catalog");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown error";
      log.warn({ slug, message }, "could not archive sample game");
    }
  }
}

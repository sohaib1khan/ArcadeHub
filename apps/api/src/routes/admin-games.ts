import {
  reorderGamesRequestSchema,
  rollbackGameRequestSchema,
  updateGameRequestSchema,
} from "@arcadehub/shared";
import type { FastifyPluginAsync } from "fastify";
import { writeAuditLog } from "../audit.js";
import type { AppConfig } from "../config.js";
import { HttpError } from "../errors.js";
import {
  archiveGame,
  getAdminGame,
  installGameVersion,
  listAdminGames,
  reorderGames,
  rollbackGame,
  updateGame,
} from "../games/store.js";
import { validateGameZip } from "../games/validate-zip.js";
import { requireAdmin, requireCsrf } from "../session.js";
import { getUploadGameMaxMb } from "../settings.js";
import { parseBody } from "../validate.js";

export const adminGameRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.get("/api/admin/games", async (request) => {
    requireAdmin(request);
    const games = await listAdminGames(config.dataDir);
    return { games };
  });

  app.get("/api/admin/games/:id", async (request) => {
    requireAdmin(request);
    const { id } = request.params as { id: string };
    const game = await getAdminGame(config.dataDir, id);
    if (!game) {
      throw new HttpError(404, "not_found", "Game not found.");
    }
    return { game };
  });

  app.post("/api/admin/games/upload", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);

    const maxMb = await getUploadGameMaxMb();
    const maxBytes = maxMb * 1024 * 1024;
    const file = await request.file({
      limits: { fileSize: maxBytes, files: 1 },
    });
    if (!file) {
      throw new HttpError(400, "missing_file", "Upload a .zip game package.");
    }
    if (!file.filename.toLowerCase().endsWith(".zip")) {
      throw new HttpError(400, "invalid_file", "Game packages must be .zip files.");
    }

    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of file.file) {
      total += chunk.length;
      if (total > maxBytes) {
        throw new HttpError(413, "too_large", `Zip exceeds the ${maxMb} MB upload limit.`);
      }
      chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    const validated = validateGameZip(buffer);
    if (!validated.report.ok || !validated.manifest) {
      return {
        report: validated.report,
        game: null,
      };
    }

    // If this slug already belongs to a different live game version path, installGameVersion updates it.
    const game = await installGameVersion({
      dataDir: config.dataDir,
      manifest: validated.manifest,
      zip: validated.zip,
      uploadedBy: auth.user.id,
    });

    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.game_upload",
      target: game.id,
      meta: { slug: game.slug, version: game.activeVersion },
    });

    return { report: validated.report, game };
  });

  app.patch("/api/admin/games/:id", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const body = parseBody(updateGameRequestSchema, request.body);
    const game = await updateGame(config.dataDir, id, body);
    if (!game) {
      throw new HttpError(404, "not_found", "Game not found.");
    }
    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.game_update",
      target: id,
      meta: { fields: Object.keys(body) },
    });
    return { game };
  });

  app.post("/api/admin/games/:id/rollback", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const body = parseBody(rollbackGameRequestSchema, request.body);
    const game = await rollbackGame(config.dataDir, id, body.version);
    if (!game) {
      throw new HttpError(404, "not_found", "Game or version not found.");
    }
    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.game_rollback",
      target: id,
      meta: { version: body.version },
    });
    return { game };
  });

  app.post("/api/admin/games/reorder", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const body = parseBody(reorderGamesRequestSchema, request.body);
    await reorderGames(body.orderedIds);
    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.game_reorder",
      target: "games",
      meta: { count: body.orderedIds.length },
    });
    const games = await listAdminGames(config.dataDir);
    return { games };
  });

  app.delete("/api/admin/games/:id", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const { id } = request.params as { id: string };
    const ok = await archiveGame(config.dataDir, id);
    if (!ok) {
      throw new HttpError(404, "not_found", "Game not found.");
    }
    await writeAuditLog({
      actorId: auth.user.id,
      action: "admin.game_delete",
      target: id,
    });
    return { ok: true };
  });
};

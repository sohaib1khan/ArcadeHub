import {
  QUEST_TOWN_ID,
  defaultQuestProgress,
  missionsFileSchema,
  questProgressStateSchema,
  type QuestProgressState,
} from "@arcadehub/shared";
import type { Prisma } from "@prisma/client";
import type { FastifyPluginAsync } from "fastify";
import type { AppConfig } from "../config.js";
import { writeAuditLog } from "../audit.js";
import { getPrisma } from "../prisma.js";
import { loadMissions, saveMissions } from "../quest/missions-store.js";
import { requireActiveUser, requireAdmin, requireCsrf } from "../session.js";
import { parseBody } from "../validate.js";

function asState(raw: unknown): QuestProgressState {
  const parsed = questProgressStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : defaultQuestProgress();
}

export const questTownRoutes: FastifyPluginAsync<{ config: AppConfig }> = async (app, opts) => {
  const { config } = opts;

  app.get("/api/quest-town/missions", async (request) => {
    requireActiveUser(request);
    const missions = await loadMissions(config.dataDir);
    return { missions };
  });

  app.get("/api/quest-town/progress", async (request) => {
    const auth = requireActiveUser(request);
    const row = await getPrisma().questProgress.findUnique({
      where: {
        userId_questId: { userId: auth.user.id, questId: QUEST_TOWN_ID },
      },
    });
    return {
      progress: row ? asState(row.state) : defaultQuestProgress(),
    };
  });

  app.put("/api/quest-town/progress", async (request) => {
    const auth = requireActiveUser(request);
    requireCsrf(request);
    const body = parseBody(questProgressStateSchema, request.body);
    const state = body as unknown as Prisma.InputJsonValue;
    await getPrisma().questProgress.upsert({
      where: {
        userId_questId: { userId: auth.user.id, questId: QUEST_TOWN_ID },
      },
      create: {
        userId: auth.user.id,
        questId: QUEST_TOWN_ID,
        state,
      },
      update: { state },
    });
    return { ok: true, progress: body };
  });

  app.get("/api/admin/quest-town/missions", async (request) => {
    requireAdmin(request);
    return { missions: await loadMissions(config.dataDir) };
  });

  app.put("/api/admin/quest-town/missions", async (request) => {
    const auth = requireAdmin(request);
    requireCsrf(request);
    const body = parseBody(missionsFileSchema, request.body);
    await saveMissions(config.dataDir, body);
    await writeAuditLog({
      actorId: auth.user.id,
      action: "quest_town.missions_update",
      target: QUEST_TOWN_ID,
      meta: { count: body.missions.length },
    });
    return { missions: body };
  });
};

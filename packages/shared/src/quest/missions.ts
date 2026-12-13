import { z } from "zod";

export const QUEST_TOWN_ROOM = "quest_town";
export const QUEST_TOWN_ID = "quest-town";

export const missionRewardSchema = z.object({
  itemId: z.string().trim().min(1).max(40),
  qty: z.number().int().min(1).max(99).default(1),
});

export const missionSchema = z.object({
  id: z.string().trim().min(1).max(40).regex(/^[a-z0-9_-]+$/i),
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(400),
  type: z.enum(["talk", "collect", "fetch"]),
  npcId: z.string().trim().min(1).max(40).optional(),
  itemId: z.string().trim().min(1).max(40).optional(),
  count: z.number().int().min(1).max(20).optional(),
  giveItemId: z.string().trim().min(1).max(40).optional(),
  giveCount: z.number().int().min(1).max(20).optional(),
  requires: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  reward: missionRewardSchema.optional(),
});

export type Mission = z.infer<typeof missionSchema>;

export const missionsFileSchema = z.object({
  version: z.literal(1),
  missions: z.array(missionSchema).min(1).max(50),
});

export type MissionsFile = z.infer<typeof missionsFileSchema>;

export const questInventorySchema = z.record(z.string(), z.number().int().nonnegative());

export const questProgressStateSchema = z.object({
  active: z.array(z.string()).max(20),
  completed: z.array(z.string()).max(50),
  inventory: questInventorySchema,
  /** Soft flags (e.g. talked:mayor). */
  flags: z.record(z.string(), z.boolean()).default({}),
  /** Last known map position for resume. */
  x: z.number().optional(),
  y: z.number().optional(),
});

export type QuestProgressState = z.infer<typeof questProgressStateSchema>;

export function defaultQuestProgress(): QuestProgressState {
  return {
    active: ["welcome"],
    completed: [],
    inventory: {},
    flags: {},
  };
}

export const DEFAULT_MISSIONS: MissionsFile = {
  version: 1,
  missions: [
    {
      id: "welcome",
      title: "Town greeting",
      description: "Talk to Mayor Pip near the fountain.",
      type: "talk",
      npcId: "mayor",
      requires: [],
      reward: { itemId: "town_badge", qty: 1 },
    },
    {
      id: "fetch_herbs",
      title: "Herb run",
      description: "Collect 3 glowing herbs in the park.",
      type: "collect",
      itemId: "herb",
      count: 3,
      requires: ["welcome"],
      reward: { itemId: "coin", qty: 5 },
    },
    {
      id: "deliver_herbs",
      title: "Healer delivery",
      description: "Bring 2 herbs to Healer Fern.",
      type: "fetch",
      npcId: "healer",
      giveItemId: "herb",
      giveCount: 2,
      requires: ["fetch_herbs"],
      reward: { itemId: "salve", qty: 1 },
    },
    {
      id: "meet_smith",
      title: "Meet the smith",
      description: "Say hello to Forge at the anvil near the east houses.",
      type: "talk",
      npcId: "smith",
      requires: ["welcome"],
      reward: { itemId: "coin", qty: 2 },
    },
    {
      id: "scrap_hunt",
      title: "Scrap hunt",
      description: "Pick up 2 scrap bits around the forge yard.",
      type: "collect",
      itemId: "scrap",
      count: 2,
      requires: ["meet_smith"],
      reward: { itemId: "coin", qty: 4 },
    },
    {
      id: "deliver_scrap",
      title: "Anvil order",
      description: "Bring 2 scrap to Forge.",
      type: "fetch",
      npcId: "smith",
      giveItemId: "scrap",
      giveCount: 2,
      requires: ["scrap_hunt"],
      reward: { itemId: "iron_charm", qty: 1 },
    },
    {
      id: "baker_hello",
      title: "Sweet introduction",
      description: "Talk to Baker Crumb by the bakery.",
      type: "talk",
      npcId: "baker",
      requires: ["welcome"],
      reward: { itemId: "cookie", qty: 1 },
    },
    {
      id: "berry_pick",
      title: "Berry basket",
      description: "Collect 3 berries near the south bushes.",
      type: "collect",
      itemId: "berry",
      count: 3,
      requires: ["baker_hello"],
      reward: { itemId: "coin", qty: 3 },
    },
    {
      id: "deliver_berries",
      title: "Pie day",
      description: "Bring 3 berries to Baker Crumb.",
      type: "fetch",
      npcId: "baker",
      giveItemId: "berry",
      giveCount: 3,
      requires: ["berry_pick"],
      reward: { itemId: "pie", qty: 1 },
    },
    {
      id: "guard_report",
      title: "Gate report",
      description: "Check in with Guard Rell at the south path.",
      type: "talk",
      npcId: "guard",
      requires: ["deliver_herbs", "deliver_scrap"],
      reward: { itemId: "coin", qty: 8 },
    },
  ],
};

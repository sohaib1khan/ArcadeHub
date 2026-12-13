import {
  DEFAULT_MISSIONS,
  missionsFileSchema,
  type MissionsFile,
} from "@arcadehub/shared";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

function missionsPath(dataDir: string): string {
  return path.join(dataDir, "quest-town", "missions.json");
}

export async function loadMissions(dataDir: string): Promise<MissionsFile> {
  const file = missionsPath(dataDir);
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
    return missionsFileSchema.parse(raw);
  } catch {
    await saveMissions(dataDir, DEFAULT_MISSIONS);
    return DEFAULT_MISSIONS;
  }
}

export async function saveMissions(dataDir: string, data: MissionsFile): Promise<void> {
  const parsed = missionsFileSchema.parse(data);
  const dir = path.dirname(missionsPath(dataDir));
  await mkdir(dir, { recursive: true });
  await writeFile(missionsPath(dataDir), `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
}

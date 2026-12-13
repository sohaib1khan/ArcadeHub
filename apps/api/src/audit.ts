import type { Prisma } from "@prisma/client";
import { getPrisma } from "./prisma.js";

export async function writeAuditLog(input: {
  actorId?: string | null;
  action: string;
  target?: string | null;
  meta?: Prisma.InputJsonValue;
}): Promise<void> {
  await getPrisma().auditLog.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      target: input.target ?? null,
      meta: input.meta,
    },
  });
}

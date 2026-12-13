import {
  builtinAvatarPath,
  defaultUserPrefs,
  type BuiltinAvatarId,
  type PublicUser,
  type UserPrefs,
} from "@arcadehub/shared";
import type {
  ColorblindMode,
  User,
  UserPrefs as PrismaPrefs,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { HttpError } from "./errors.js";
import { getPrisma } from "./prisma.js";

export type UserWithPrefs = User & { prefs: PrismaPrefs | null };

export function toPublicUser(user: UserWithPrefs): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
    lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
    prefs: prefsFromRow(user.prefs),
  };
}

export function prefsFromRow(prefs: PrismaPrefs | null): UserPrefs {
  if (!prefs) {
    return { ...defaultUserPrefs };
  }
  return {
    textScale: normalizeTextScale(prefs.textScale),
    highContrast: prefs.highContrast,
    reducedMotion: prefs.reducedMotion,
    colorblindMode: prefs.colorblindMode,
    sfxVolume: prefs.sfxVolume,
    musicVolume: "musicVolume" in prefs ? Number(prefs.musicVolume) : 70,
    readChatAloud: prefs.readChatAloud,
    largeTouchControls: prefs.largeTouchControls,
  };
}

function normalizeTextScale(value: number): UserPrefs["textScale"] {
  if (value === 125 || value === 150 || value === 200) {
    return value;
  }
  return 100;
}

export async function findUserById(id: string): Promise<UserWithPrefs | null> {
  return getPrisma().user.findUnique({
    where: { id },
    include: { prefs: true },
  });
}

export async function findUserByEmail(email: string): Promise<UserWithPrefs | null> {
  return getPrisma().user.findUnique({
    where: { email: email.toLowerCase() },
    include: { prefs: true },
  });
}

export async function countActiveAdmins(excludeUserId?: string): Promise<number> {
  return getPrisma().user.count({
    where: {
      role: "admin",
      status: "active",
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
  });
}

/**
 * Refuse changes that would leave the arcade with no active admin.
 * Call this before demoting, disabling, or deleting an admin.
 */
export async function assertKeepsActiveAdmin(input: {
  user: Pick<User, "id" | "role" | "status">;
  nextRole?: UserRole;
  nextStatus?: UserStatus;
  deleting?: boolean;
}): Promise<void> {
  const staysActiveAdmin =
    !input.deleting &&
    (input.nextRole ?? input.user.role) === "admin" &&
    (input.nextStatus ?? input.user.status) === "active";

  if (staysActiveAdmin) {
    return;
  }

  if (input.user.role !== "admin" || input.user.status !== "active") {
    return;
  }

  const others = await countActiveAdmins(input.user.id);
  if (others < 1) {
    throw new HttpError(
      400,
      "last_admin",
      "At least one active admin must remain. Promote another admin first.",
    );
  }
}

export function avatarUrlForBuiltin(id: BuiltinAvatarId): string {
  return builtinAvatarPath(id);
}

export async function touchLastSeen(userId: string): Promise<void> {
  await getPrisma().user.update({
    where: { id: userId },
    data: { lastSeenAt: new Date() },
  });
}

export type PrefsUpdate = Partial<{
  textScale: number;
  highContrast: boolean;
  reducedMotion: boolean;
  colorblindMode: ColorblindMode;
  sfxVolume: number;
  musicVolume: number;
  readChatAloud: boolean;
  largeTouchControls: boolean;
}>;

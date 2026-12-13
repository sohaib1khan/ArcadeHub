import {
  adminSettingsSchema,
  defaultUserPrefs,
  maskSecret,
  settingKeys,
  signupModeSchema,
  type AdminSettings,
  type PublicAuthOptions,
  type SignupMode,
  type TextScale,
  type ColorblindMode,
  type UpdateAdminSettings,
} from "@arcadehub/shared";
import { decryptSecret, encryptSecret, isEncryptedSecret } from "./crypto-secret.js";
import { getPrisma } from "./prisma.js";

let dataDirForSecrets = process.env.DATA_DIR ?? "";

export function setSettingsDataDir(dataDir: string): void {
  dataDirForSecrets = dataDir;
}

export async function isSetupComplete(): Promise<boolean> {
  const row = await getPrisma().setting.findUnique({
    where: { key: settingKeys.setupComplete },
  });
  return row?.value === "true";
}

export async function getSetting(key: string): Promise<string | undefined> {
  const row = await getPrisma().setting.findUnique({ where: { key } });
  return row?.value;
}

export async function setSetting(key: string, value: string, isSecret = false): Promise<void> {
  let stored = value;
  if (isSecret) {
    if (!dataDirForSecrets) {
      throw new Error("Settings data directory is not configured.");
    }
    stored = await encryptSecret(dataDirForSecrets, value);
  }
  await getPrisma().setting.upsert({
    where: { key },
    create: { key, value: stored, isSecret },
    update: { value: stored, isSecret },
  });
}

export async function getSecretSetting(key: string): Promise<string | undefined> {
  const row = await getPrisma().setting.findUnique({ where: { key } });
  if (!row?.value) return undefined;
  if (!row.isSecret) return row.value;
  if (!dataDirForSecrets) {
    throw new Error("Settings data directory is not configured.");
  }
  if (!isEncryptedSecret(row.value)) {
    // Migrate an accidental plaintext secret into encrypted form on read.
    const plain = row.value;
    await setSetting(key, plain, true);
    return plain;
  }
  return decryptSecret(dataDirForSecrets, row.value);
}

export async function getSiteName(): Promise<string> {
  return (await getSetting(settingKeys.siteName)) ?? "ArcadeHub";
}

export async function getPublicUrl(): Promise<string> {
  return (await getSetting(settingKeys.publicUrl)) ?? "http://127.0.0.1:3000";
}

export async function getGameFilesOrigin(): Promise<string> {
  return (await getSetting(settingKeys.gameFilesOrigin)) ?? (await getPublicUrl());
}

export async function getGameServerUrl(): Promise<string> {
  return (await getSetting(settingKeys.gameServerUrl)) ?? "http://127.0.0.1:2567";
}

export async function isPublicDemoEnabled(): Promise<boolean> {
  return asBool(await getSetting(settingKeys.featurePublicDemo), true);
}

export async function getUploadGameMaxMb(): Promise<number> {
  return asInt(await getSetting(settingKeys.uploadGameMaxMb), 200);
}

export async function getSignupMode(): Promise<SignupMode> {
  const raw = await getSetting(settingKeys.signupMode);
  const parsed = signupModeSchema.safeParse(raw ?? "open_with_approval");
  return parsed.success ? parsed.data : "open_with_approval";
}

export async function isEmailConfigured(): Promise<boolean> {
  const key = await getSecretSetting(settingKeys.resendApiKey);
  const from = await getSetting(settingKeys.resendFromEmail);
  return Boolean(key && from);
}

export async function getPublicAuthOptions(): Promise<PublicAuthOptions> {
  const signupMode = await getSignupMode();
  const emailConfigured = await isEmailConfigured();
  const signupOpen =
    emailConfigured && (signupMode === "open_with_approval" || signupMode === "invite_only");
  return {
    signupMode,
    emailConfigured,
    signupOpen,
    siteName: await getSiteName(),
  };
}

function asBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value === "true";
}

function asInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export async function getAdminSettings(): Promise<AdminSettings> {
  const apiKey = await getSecretSetting(settingKeys.resendApiKey);
  const textScaleRaw = asInt(await getSetting(settingKeys.defaultTextScale), 100);
  const textScale = ([100, 125, 150, 200].includes(textScaleRaw) ? textScaleRaw : 100) as TextScale;
  const colorblindRaw = (await getSetting(settingKeys.defaultColorblindMode)) ?? "off";
  const colorblindMode = (
    ["off", "deuteranopia", "protanopia"].includes(colorblindRaw) ? colorblindRaw : "off"
  ) as ColorblindMode;

  return adminSettingsSchema.parse({
    siteName: (await getSetting(settingKeys.siteName)) ?? "ArcadeHub",
    publicUrl: (await getSetting(settingKeys.publicUrl)) ?? "",
    gameFilesOrigin: (await getSetting(settingKeys.gameFilesOrigin)) ?? "",
    gameServerUrl: (await getSetting(settingKeys.gameServerUrl)) ?? "http://127.0.0.1:2567",
    signupMode: await getSignupMode(),
    resendApiKey: maskSecret(apiKey),
    resendFromEmail: (await getSetting(settingKeys.resendFromEmail)) ?? "",
    resendFromName: (await getSetting(settingKeys.resendFromName)) ?? "ArcadeHub",
    emailConfigured: await isEmailConfigured(),
    uploadGameMaxMb: asInt(await getSetting(settingKeys.uploadGameMaxMb), 200),
    uploadVideoMaxMb: asInt(await getSetting(settingKeys.uploadVideoMaxMb), 50),
    featureChat: asBool(await getSetting(settingKeys.featureChat), true),
    featureFriends: asBool(await getSetting(settingKeys.featureFriends), true),
    featureLeaderboards: asBool(await getSetting(settingKeys.featureLeaderboards), true),
    featurePublicDemo: asBool(await getSetting(settingKeys.featurePublicDemo), true),
    defaultTextScale: textScale,
    defaultHighContrast: asBool(
      await getSetting(settingKeys.defaultHighContrast),
      defaultUserPrefs.highContrast,
    ),
    defaultReducedMotion: asBool(
      await getSetting(settingKeys.defaultReducedMotion),
      defaultUserPrefs.reducedMotion,
    ),
    defaultColorblindMode: colorblindMode,
  });
}

export async function updateAdminSettings(input: UpdateAdminSettings): Promise<AdminSettings> {
  const entries: Array<[string, string, boolean]> = [];

  if (input.siteName !== undefined) entries.push([settingKeys.siteName, input.siteName, false]);
  if (input.publicUrl !== undefined) entries.push([settingKeys.publicUrl, input.publicUrl, false]);
  if (input.gameFilesOrigin !== undefined) {
    entries.push([settingKeys.gameFilesOrigin, input.gameFilesOrigin, false]);
  }
  if (input.gameServerUrl !== undefined) {
    entries.push([settingKeys.gameServerUrl, input.gameServerUrl, false]);
  }
  if (input.signupMode !== undefined) {
    entries.push([settingKeys.signupMode, input.signupMode, false]);
  }
  if (input.resendApiKey !== undefined && input.resendApiKey.length > 0) {
    entries.push([settingKeys.resendApiKey, input.resendApiKey, true]);
  }
  if (input.resendFromEmail !== undefined) {
    entries.push([settingKeys.resendFromEmail, input.resendFromEmail, false]);
  }
  if (input.resendFromName !== undefined) {
    entries.push([settingKeys.resendFromName, input.resendFromName, false]);
  }
  if (input.uploadGameMaxMb !== undefined) {
    entries.push([settingKeys.uploadGameMaxMb, String(input.uploadGameMaxMb), false]);
  }
  if (input.uploadVideoMaxMb !== undefined) {
    entries.push([settingKeys.uploadVideoMaxMb, String(input.uploadVideoMaxMb), false]);
  }
  if (input.featureChat !== undefined) {
    entries.push([settingKeys.featureChat, String(input.featureChat), false]);
  }
  if (input.featureFriends !== undefined) {
    entries.push([settingKeys.featureFriends, String(input.featureFriends), false]);
  }
  if (input.featureLeaderboards !== undefined) {
    entries.push([settingKeys.featureLeaderboards, String(input.featureLeaderboards), false]);
  }
  if (input.featurePublicDemo !== undefined) {
    entries.push([settingKeys.featurePublicDemo, String(input.featurePublicDemo), false]);
  }
  if (input.defaultTextScale !== undefined) {
    entries.push([settingKeys.defaultTextScale, String(input.defaultTextScale), false]);
  }
  if (input.defaultHighContrast !== undefined) {
    entries.push([settingKeys.defaultHighContrast, String(input.defaultHighContrast), false]);
  }
  if (input.defaultReducedMotion !== undefined) {
    entries.push([settingKeys.defaultReducedMotion, String(input.defaultReducedMotion), false]);
  }
  if (input.defaultColorblindMode !== undefined) {
    entries.push([settingKeys.defaultColorblindMode, input.defaultColorblindMode, false]);
  }

  for (const [key, value, isSecret] of entries) {
    await setSetting(key, value, isSecret);
  }

  return getAdminSettings();
}

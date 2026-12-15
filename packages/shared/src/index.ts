import { z } from "zod";

/**
 * Temporary room used in Phase 1 to prove the multiplayer server accepts a connection.
 * Real games register their own room names later.
 */
export const ECHO_ROOM_NAME = "echo";

/**
 * GET /health on the API and the game server.
 * One schema, imported by both sides, so a mismatch fails at compile time.
 */
export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.string().min(1),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

/** Payload for the Phase 1 echo room. Text only, capped so a client cannot send a huge blob. */
export const echoMessageSchema = z.object({
  text: z.string().max(500),
});

export type EchoMessage = z.infer<typeof echoMessageSchema>;

// --- Auth and users (Phase 2) ------------------------------------------------

export const userRoles = ["admin", "player"] as const;
export const userRoleSchema = z.enum(userRoles);
export type UserRole = z.infer<typeof userRoleSchema>;

export const userStatuses = [
  "unverified",
  "pending_approval",
  "active",
  "denied",
  "disabled",
] as const;
export const userStatusSchema = z.enum(userStatuses);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const textScales = [100, 125, 150, 200] as const;
export const textScaleSchema = z.union([
  z.literal(100),
  z.literal(125),
  z.literal(150),
  z.literal(200),
]);
export type TextScale = z.infer<typeof textScaleSchema>;

export const colorblindModes = ["off", "deuteranopia", "protanopia"] as const;
export const colorblindModeSchema = z.enum(colorblindModes);
export type ColorblindMode = z.infer<typeof colorblindModeSchema>;

/** Built-in avatar ids. The UI and API share this list so a fake id is rejected. */
export const builtinAvatarIds = [
  "orb-cyan",
  "orb-magenta",
  "orb-yellow",
  "orb-green",
  "square-cyan",
  "square-magenta",
  "square-yellow",
  "square-green",
] as const;
export const builtinAvatarIdSchema = z.enum(builtinAvatarIds);
export type BuiltinAvatarId = z.infer<typeof builtinAvatarIdSchema>;

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Display name must be at least 2 characters.")
  .max(32, "Display name must be at most 32 characters.")
  .regex(/^[\p{L}\p{N} _.'-]+$/u, "Display name can use letters, numbers, spaces, and . _ ' -");

export const emailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254)
  .transform((value) => value.toLowerCase());

/**
 * Password rules shared by signup, setup, and password changes.
 * The strength meter on the client uses scorePassword().
 */
export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(200, "Password is too long.");

export const absoluteUrlSchema = z
  .string()
  .trim()
  .url("Enter a full URL, starting with http:// or https://")
  .max(500);

export const siteNameSchema = z
  .string()
  .trim()
  .min(1, "Site name is required.")
  .max(80, "Site name must be at most 80 characters.");

export const userPrefsSchema = z.object({
  textScale: textScaleSchema,
  highContrast: z.boolean(),
  reducedMotion: z.boolean(),
  colorblindMode: colorblindModeSchema,
  sfxVolume: z.number().min(0).max(100),
  musicVolume: z.number().min(0).max(100),
  readChatAloud: z.boolean(),
  largeTouchControls: z.boolean(),
});

export type UserPrefs = z.infer<typeof userPrefsSchema>;

export const defaultUserPrefs: UserPrefs = {
  textScale: 100,
  highContrast: false,
  reducedMotion: false,
  colorblindMode: "off",
  sfxVolume: 80,
  musicVolume: 70,
  readChatAloud: false,
  largeTouchControls: false,
};

export const publicUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string(),
  role: userRoleSchema,
  status: userStatusSchema,
  avatarUrl: z.string().nullable(),
  createdAt: z.string(),
  lastSeenAt: z.string().nullable(),
  prefs: userPrefsSchema,
});

export type PublicUser = z.infer<typeof publicUserSchema>;

export const setupStatusSchema = z.object({
  setupComplete: z.boolean(),
  siteName: z.string(),
});

export type SetupStatus = z.infer<typeof setupStatusSchema>;

export const setupRequestSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  siteName: siteNameSchema.default("ArcadeHub"),
  publicUrl: absoluteUrlSchema,
  gameFilesOrigin: absoluteUrlSchema,
});

export type SetupRequest = z.infer<typeof setupRequestSchema>;

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const sessionResponseSchema = z.object({
  user: publicUserSchema,
  csrfToken: z.string().min(1),
});

export type SessionResponse = z.infer<typeof sessionResponseSchema>;

export const updateProfileRequestSchema = z.object({
  displayName: displayNameSchema.optional(),
  avatarBuiltin: builtinAvatarIdSchema.optional(),
});

export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;

export const changePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export const updatePrefsRequestSchema = userPrefsSchema.partial();

export type UpdatePrefsRequest = z.infer<typeof updatePrefsRequestSchema>;

export const createUserRequestSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  role: userRoleSchema.default("player"),
  status: userStatusSchema.default("active"),
});

export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;

export const updateUserRequestSchema = z.object({
  displayName: displayNameSchema.optional(),
  email: emailSchema.optional(),
  role: userRoleSchema.optional(),
  status: userStatusSchema.optional(),
  password: passwordSchema.optional(),
});

export type UpdateUserRequest = z.infer<typeof updateUserRequestSchema>;

export const userListQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: userStatusSchema.optional(),
  role: userRoleSchema.optional(),
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;

export const userListResponseSchema = z.object({
  users: z.array(publicUserSchema),
});

export type UserListResponse = z.infer<typeof userListResponseSchema>;

export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
  details: z.unknown().optional(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

/** Keys stored in the settings table. Secret values are encrypted at rest. */
export const settingKeys = {
  setupComplete: "setupComplete",
  siteName: "siteName",
  publicUrl: "publicUrl",
  gameFilesOrigin: "gameFilesOrigin",
  gameServerUrl: "gameServerUrl",
  signupMode: "signupMode",
  resendApiKey: "resendApiKey",
  resendFromEmail: "resendFromEmail",
  resendFromName: "resendFromName",
  uploadGameMaxMb: "uploadGameMaxMb",
  uploadVideoMaxMb: "uploadVideoMaxMb",
  featureChat: "featureChat",
  featureFriends: "featureFriends",
  featureLeaderboards: "featureLeaderboards",
  featurePublicDemo: "featurePublicDemo",
  defaultTextScale: "defaultTextScale",
  defaultHighContrast: "defaultHighContrast",
  defaultReducedMotion: "defaultReducedMotion",
  defaultColorblindMode: "defaultColorblindMode",
} as const;

export type SettingKey = (typeof settingKeys)[keyof typeof settingKeys];

// --- Settings, sign-up, invites (Phase 3) ------------------------------------

export const signupModes = ["open_with_approval", "invite_only", "closed"] as const;
export const signupModeSchema = z.enum(signupModes);
export type SignupMode = z.infer<typeof signupModeSchema>;

/** Fake Resend key used only in tests and local outbox mode. Never a real secret. */
export const FAKE_RESEND_API_KEY = "re_test_FAKE";

export const maskedSecretSchema = z.object({
  configured: z.boolean(),
  masked: z.string().nullable(),
});

export type MaskedSecret = z.infer<typeof maskedSecretSchema>;

export const adminSettingsSchema = z.object({
  siteName: z.string(),
  publicUrl: z.string(),
  gameFilesOrigin: z.string(),
  gameServerUrl: z.string(),
  signupMode: signupModeSchema,
  resendApiKey: maskedSecretSchema,
  resendFromEmail: z.string(),
  resendFromName: z.string(),
  emailConfigured: z.boolean(),
  uploadGameMaxMb: z.number().int().positive(),
  uploadVideoMaxMb: z.number().int().positive(),
  featureChat: z.boolean(),
  featureFriends: z.boolean(),
  featureLeaderboards: z.boolean(),
  featurePublicDemo: z.boolean(),
  defaultTextScale: textScaleSchema,
  defaultHighContrast: z.boolean(),
  defaultReducedMotion: z.boolean(),
  defaultColorblindMode: colorblindModeSchema,
});

export type AdminSettings = z.infer<typeof adminSettingsSchema>;

export const updateAdminSettingsSchema = z.object({
  siteName: siteNameSchema.optional(),
  publicUrl: absoluteUrlSchema.optional(),
  gameFilesOrigin: absoluteUrlSchema.optional(),
  gameServerUrl: absoluteUrlSchema.optional(),
  signupMode: signupModeSchema.optional(),
  // Omit or leave empty to keep the current key. Send a new value to replace it.
  resendApiKey: z.string().min(1).max(200).optional(),
  resendFromEmail: emailSchema.optional(),
  resendFromName: z.string().trim().min(1).max(80).optional(),
  uploadGameMaxMb: z.number().int().min(1).max(2000).optional(),
  uploadVideoMaxMb: z.number().int().min(1).max(500).optional(),
  featureChat: z.boolean().optional(),
  featureFriends: z.boolean().optional(),
  featureLeaderboards: z.boolean().optional(),
  featurePublicDemo: z.boolean().optional(),
  defaultTextScale: textScaleSchema.optional(),
  defaultHighContrast: z.boolean().optional(),
  defaultReducedMotion: z.boolean().optional(),
  defaultColorblindMode: colorblindModeSchema.optional(),
});

export type UpdateAdminSettings = z.infer<typeof updateAdminSettingsSchema>;

export const testEmailRequestSchema = z.object({
  to: emailSchema,
});

export type TestEmailRequest = z.infer<typeof testEmailRequestSchema>;

export const publicAuthOptionsSchema = z.object({
  signupMode: signupModeSchema,
  emailConfigured: z.boolean(),
  signupOpen: z.boolean(),
  siteName: z.string(),
});

export type PublicAuthOptions = z.infer<typeof publicAuthOptionsSchema>;

export const signupRequestSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  inviteCode: z.string().trim().max(64).optional(),
});

export type SignupRequest = z.infer<typeof signupRequestSchema>;

export const verifyEmailRequestSchema = z.object({
  token: z.string().min(1).max(200),
});

export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;

export const forgotPasswordRequestSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordRequest = z.infer<typeof forgotPasswordRequestSchema>;

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(1).max(200),
  newPassword: passwordSchema,
});

export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

export const createInviteRequestSchema = z.object({
  maxUses: z.number().int().min(1).max(1000).default(1),
  expiresAt: z.string().datetime().nullable().optional(),
});

export type CreateInviteRequest = z.infer<typeof createInviteRequestSchema>;

export const inviteCodeSchema = z.object({
  id: z.string(),
  code: z.string(),
  maxUses: z.number().int(),
  uses: z.number().int(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
  createdBy: z.string(),
});

export type InviteCodeView = z.infer<typeof inviteCodeSchema>;

export const inviteListResponseSchema = z.object({
  invites: z.array(inviteCodeSchema),
});

export type InviteListResponse = z.infer<typeof inviteListResponseSchema>;

/** Mask a secret for the UI. Never returns the full value. */
export function maskSecret(value: string | null | undefined): MaskedSecret {
  if (!value) {
    return { configured: false, masked: null };
  }
  if (value.length <= 8) {
    return { configured: true, masked: `${value.slice(0, 2)}••••` };
  }
  const prefix = value.slice(0, 3);
  const suffix = value.slice(-4);
  return { configured: true, masked: `${prefix}••••••••${suffix}` };
}

/**
 * Rough password strength for the meter.
 * 0 = empty, 1 = too short, 2 = weak, 3 = ok, 4 = strong.
 */
export function scorePassword(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0;
  if (password.length < 10) return 1;

  let classes = 0;
  if (/[a-z]/.test(password)) classes += 1;
  if (/[A-Z]/.test(password)) classes += 1;
  if (/[0-9]/.test(password)) classes += 1;
  if (/[^A-Za-z0-9]/.test(password)) classes += 1;

  if (password.length >= 14 && classes >= 3) return 4;
  if (password.length >= 12 && classes >= 2) return 3;
  if (classes >= 2) return 2;
  return 1;
}

export function passwordStrengthLabel(score: 0 | 1 | 2 | 3 | 4): string {
  switch (score) {
    case 0:
      return "Enter a password";
    case 1:
      return "Too short";
    case 2:
      return "Weak";
    case 3:
      return "Good";
    case 4:
      return "Strong";
  }
}

export function builtinAvatarPath(id: BuiltinAvatarId): string {
  return `/avatars/builtin/${id}.svg`;
}

// --- Games (Phase 4) ---------------------------------------------------------

export const gameCategories = ["board", "fighting", "adventure", "arcade", "puzzle"] as const;
export const gameCategorySchema = z.enum(gameCategories);
export type GameCategory = z.infer<typeof gameCategorySchema>;

export const multiplayerModes = ["none", "local", "turn-based", "realtime", "custom-server"] as const;
export const multiplayerModeSchema = z.enum(multiplayerModes);
export type MultiplayerMode = z.infer<typeof multiplayerModeSchema>;

export const gameOrientations = ["any", "landscape", "portrait"] as const;
export const gameOrientationSchema = z.enum(gameOrientations);
export type GameOrientation = z.infer<typeof gameOrientationSchema>;

export const gameSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers, and hyphens.");

export const gameVersionSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^\d+\.\d+\.\d+$/, "Version must look like 1.0.0");

export const gameControlSchema = z.object({
  action: z.string().trim().min(1).max(80),
  keyboard: z.string().trim().max(80).optional(),
  touch: z.string().trim().max(80).optional(),
});

export type GameControl = z.infer<typeof gameControlSchema>;

export const gameResourceKinds = ["guide", "video", "rules"] as const;
export const gameResourceKindSchema = z.enum(gameResourceKinds);
export type GameResourceKind = z.infer<typeof gameResourceKindSchema>;

export const gameResourceSchema = z.object({
  title: z.string().trim().min(1).max(120),
  url: z.string().url().max(500),
  kind: gameResourceKindSchema.default("guide"),
});

export type GameResource = z.infer<typeof gameResourceSchema>;

/** Validated contents of a game package's manifest.json */
export const gameManifestSchema = z.object({
  slug: gameSlugSchema,
  name: z.string().trim().min(1).max(80),
  version: gameVersionSchema,
  description: z.string().trim().min(1).max(500),
  category: gameCategorySchema,
  players: z.object({
    min: z.number().int().min(1).max(16),
    max: z.number().int().min(1).max(16),
  }),
  multiplayer: multiplayerModeSchema,
  serverRoom: z.string().trim().min(1).max(64).optional(),
  supportsTouch: z.boolean().default(true),
  orientation: gameOrientationSchema.default("any"),
  controls: z.array(gameControlSchema).max(20).default([]),
  hasAI: z.boolean().default(false),
  sdkVersion: z.literal("1"),
  crossOriginIsolated: z.boolean().optional(),
  howTo: z.string().trim().min(1).max(2000).optional(),
  resources: z.array(gameResourceSchema).max(12).optional(),
}).superRefine((value, ctx) => {
  if (value.players.max < value.players.min) {
    ctx.addIssue({
      code: "custom",
      message: "players.max must be >= players.min",
      path: ["players", "max"],
    });
  }
});

export type GameManifest = z.infer<typeof gameManifestSchema>;

/** File extensions allowed inside an uploaded game zip. */
export const gameAllowedExtensions = [
  "html",
  "js",
  "mjs",
  "css",
  "json",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "svg",
  "mp3",
  "ogg",
  "wav",
  "mp4",
  "webm",
  "wasm",
  "pck",
  "woff2",
  "ttf",
  "txt",
  "md",
] as const;

export const gameUploadReportSchema = z.object({
  ok: z.boolean(),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
  filesChecked: z.number().int().nonnegative(),
  manifest: gameManifestSchema.optional(),
});

export type GameUploadReport = z.infer<typeof gameUploadReportSchema>;

export const publicGameSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  category: gameCategorySchema,
  version: z.string(),
  enabled: z.boolean(),
  featured: z.boolean(),
  sortOrder: z.number().int(),
  players: z.object({ min: z.number(), max: z.number() }),
  multiplayer: multiplayerModeSchema,
  supportsTouch: z.boolean(),
  orientation: gameOrientationSchema,
  controls: z.array(gameControlSchema),
  hasAI: z.boolean(),
  thumbnailUrl: z.string(),
  demoUrl: z.string().nullable(),
  playPath: z.string(),
  howTo: z.string().nullable(),
  resources: z.array(gameResourceSchema),
});

export type PublicGame = z.infer<typeof publicGameSchema>;

export const publicGameListSchema = z.object({
  games: z.array(publicGameSchema),
  featured: publicGameSchema.nullable(),
  publicDemo: z.boolean(),
  siteName: z.string(),
});

export type PublicGameList = z.infer<typeof publicGameListSchema>;

export const adminGameVersionSchema = z.object({
  version: z.string(),
  uploadedAt: z.string(),
  uploadedBy: z.string().nullable(),
  active: z.boolean(),
});

export type AdminGameVersion = z.infer<typeof adminGameVersionSchema>;

export const adminGameSchema = publicGameSchema.extend({
  archived: z.boolean(),
  activeVersion: z.string(),
  versions: z.array(adminGameVersionSchema),
  customServerUrl: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type AdminGame = z.infer<typeof adminGameSchema>;

export const adminGameListSchema = z.object({
  games: z.array(adminGameSchema),
});

export type AdminGameList = z.infer<typeof adminGameListSchema>;

export const updateGameRequestSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().min(1).max(500).optional(),
  enabled: z.boolean().optional(),
  featured: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  customServerUrl: absoluteUrlSchema.nullable().optional(),
});

export type UpdateGameRequest = z.infer<typeof updateGameRequestSchema>;

export const rollbackGameRequestSchema = z.object({
  version: gameVersionSchema,
});

export type RollbackGameRequest = z.infer<typeof rollbackGameRequestSchema>;

export const reorderGamesRequestSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1).max(200),
});

export type ReorderGamesRequest = z.infer<typeof reorderGamesRequestSchema>;

/** Accessibility + audio prefs the SDK exposes to games (subset of UserPrefs). */
export const arcadePlayerPrefsSchema = z.object({
  textScale: textScaleSchema,
  highContrast: z.boolean(),
  reducedMotion: z.boolean(),
  colorblindMode: colorblindModeSchema,
  sfxVolume: z.number().min(0).max(100),
  musicVolume: z.number().min(0).max(100),
});

export type ArcadePlayerPrefs = z.infer<typeof arcadePlayerPrefsSchema>;

export const arcadePlayerSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  prefs: arcadePlayerPrefsSchema,
});

export type ArcadePlayer = z.infer<typeof arcadePlayerSchema>;

// --- Scores / leaderboards (Phase 5) ----------------------------------------

export const submitScoreRequestSchema = z.object({
  score: z.number().finite().min(0).max(1_000_000_000),
});

export type SubmitScoreRequest = z.infer<typeof submitScoreRequestSchema>;

export const submitScoreResponseSchema = z.object({
  ok: z.boolean(),
  bestScore: z.number().int().nonnegative(),
  personalBest: z.boolean(),
});

export type SubmitScoreResponse = z.infer<typeof submitScoreResponseSchema>;

export const leaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  userId: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  bestScore: z.number().int().nonnegative(),
  updatedAt: z.string(),
});

export type LeaderboardEntry = z.infer<typeof leaderboardEntrySchema>;

export const leaderboardResponseSchema = z.object({
  gameSlug: z.string(),
  gameName: z.string(),
  enabled: z.boolean(),
  kind: z.enum(["score", "elo"]).default("score"),
  entries: z.array(
    leaderboardEntrySchema.extend({
      elo: z.number().int().optional(),
      wins: z.number().int().optional(),
      losses: z.number().int().optional(),
      draws: z.number().int().optional(),
    }),
  ),
  viewerBestScore: z.number().int().nonnegative().nullable(),
  viewerElo: z.number().int().nullable().optional(),
});

export type LeaderboardResponse = z.infer<typeof leaderboardResponseSchema>;

// --- Multiplayer / social (Phase 6) ------------------------------------------

export const LOBBY_ROOM_NAME = "arcade_lobby";
export const CONNECT_FOUR_ROOM = "connect_four";
export const CHECKERS_ROOM = "checkers";
export const CHESS_ROOM = "chess";
export const NEST_SIEGE_ROOM = "nest_siege";

export const gameTokenPayloadSchema = z.object({
  userId: z.string().min(1),
  displayName: z.string().min(1),
  gameSlug: z.string().min(1),
  exp: z.number().int(),
});

export type GameTokenPayload = z.infer<typeof gameTokenPayloadSchema>;

export const matchResultPlayerSchema = z.object({
  userId: z.string().min(1),
  outcome: z.enum(["win", "loss", "draw"]),
  score: z.number().int().optional(),
});

export const matchResultRequestSchema = z.object({
  gameSlug: z.string().min(1),
  roomId: z.string().min(1),
  players: z.array(matchResultPlayerSchema).min(1).max(8),
  result: z.record(z.string(), z.unknown()).optional(),
});

export type MatchResultRequest = z.infer<typeof matchResultRequestSchema>;

export const friendRequestSchema = z.object({
  displayName: displayNameSchema,
});

export type FriendRequest = z.infer<typeof friendRequestSchema>;

export const friendshipViewSchema = z.object({
  id: z.string(),
  userId: z.string(),
  friendId: z.string(),
  status: z.enum(["pending", "accepted"]),
  createdAt: z.string(),
  other: z.object({
    id: z.string(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
  }),
  incoming: z.boolean(),
});

export type FriendshipView = z.infer<typeof friendshipViewSchema>;

export const notificationViewSchema = z.object({
  id: z.string(),
  type: z.string(),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
  readAt: z.string().nullable(),
});

export type NotificationView = z.infer<typeof notificationViewSchema>;

export const chatPostSchema = z.object({
  body: z.string().trim().min(1).max(500),
});

export type ChatPost = z.infer<typeof chatPostSchema>;

export const chatMessageViewSchema = z.object({
  id: z.string(),
  channel: z.string(),
  userId: z.string(),
  displayName: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

export type ChatMessageView = z.infer<typeof chatMessageViewSchema>;

export const inviteFriendToGameSchema = z.object({
  friendId: z.string().min(1),
  gameSlug: z.string().min(1),
  roomId: z.string().min(1),
  roomCode: z.string().min(1).max(16).optional(),
});

export type InviteFriendToGame = z.infer<typeof inviteFriendToGameSchema>;

export const eloLeaderboardEntrySchema = leaderboardEntrySchema.extend({
  elo: z.number().int(),
  wins: z.number().int(),
  losses: z.number().int(),
  draws: z.number().int(),
});

export type EloLeaderboardEntry = z.infer<typeof eloLeaderboardEntrySchema>;

/** Standard Elo update. K=32 is fine for a small friends arcade. */
export function eloPair(
  ratingA: number,
  ratingB: number,
  scoreA: 0 | 0.5 | 1,
  k = 32,
): { nextA: number; nextB: number } {
  const expectA = 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
  const expectB = 1 - expectA;
  const scoreB = (1 - scoreA) as 0 | 0.5 | 1;
  return {
    nextA: Math.round(ratingA + k * (scoreA - expectA)),
    nextB: Math.round(ratingB + k * (scoreB - expectB)),
  };
}

export * as connectFour from "./board/connect-four.js";
export * as checkers from "./board/checkers.js";
export * as chess from "./board/chess.js";
export * as neonBrawl from "./fighter/neon-brawl.js";
export {
  NEON_BRAWL_ROOM,
  FIGHTER_IDS,
  FIGHTER_META,
  TICK_HZ as NEON_BRAWL_TICK_HZ,
  INPUT_DELAY_FRAMES,
} from "./fighter/neon-brawl.js";
export type {
  FighterId,
  NbInput,
  MatchState as NeonBrawlMatchState,
} from "./fighter/neon-brawl.js";

export * as questTown from "./quest/missions.js";
export {
  QUEST_TOWN_ROOM,
  QUEST_TOWN_ID,
  DEFAULT_MISSIONS,
  defaultQuestProgress,
  missionSchema,
  missionsFileSchema,
  questProgressStateSchema,
} from "./quest/missions.js";
export type {
  Mission,
  MissionsFile,
  QuestProgressState,
} from "./quest/missions.js";

export {
  NIGHT_GRID_ROOM,
  NIGHT_GRID_SLUG,
  NIGHT_GRID_WORLD,
} from "./city/night-grid.js";

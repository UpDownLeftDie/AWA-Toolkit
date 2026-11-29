import { GM } from "$";
import {
  ACHIEVEMENT_AUTOMATION_KEYS,
  type AchievementAutomationKey,
} from "./data";

const SETTINGS_KEY = "achievementSettings";
const COOLDOWNS_KEY = "achievementCooldowns";

export type AchievementAutomationToggles = Record<
  AchievementAutomationKey,
  boolean
>;

export interface AchievementSettings {
  /**
  Master switch for background visits (FAQ/Hive, news, Game Vault).
  Off by default. Category toggles only run while this is on.
  */
  runAutomatically: boolean;
  automations: AchievementAutomationToggles;
}

/**
ISO date strings (YYYY-MM-DD) or ISO timestamps for last-run tracking.
*/
export interface AutomationCooldowns {
  /**
  Last UTC date (YYYY-MM-DD) border was rotated.
  */
  borderRotatedDate?: string;
  /**
  Last personalization gallery `data-id` we successfully saved for border.
  AWA persists a different product id in `saved.border`, so rotation must
  key off this gallery id — not the remapped product id.
  */
  borderGalleryId?: number;
  /**
  Last UTC date (YYYY-MM-DD) avatar item was rotated.
  */
  avatarRotatedDate?: string;
  /**
  Last personalization gallery `data-id` we successfully saved for avatar.
  */
  avatarGalleryId?: number;
  /**
  Last UTC year-month (YYYY-MM) about-me was submitted.
  */
  aboutMeSubmittedMonth?: string;
  /**
  Last UTC date background visit automations ran.
  */
  visitPagesDate?: string;
  /**
  Legacy once-per-day markers (no longer gate watch/read catch-up).
  */
  watchVideosDate?: string;
  readArticlesDate?: string;
  gameVaultDate?: string;
  /**
  Paths already opened for Watch Videos catch-up (FIFO, capped).
  */
  watchVisitedPaths?: string[];
  /**
  1-based listing page cursor for `/ucf/Video`.
  */
  watchListingPage?: number;
  /**
  ISO timestamp when Watch 1000 (chain complete) was observed — skip further work.
  */
  watchVideosCompletedAt?: string;
  /**
  Paths already opened for Read Articles catch-up (FIFO, capped).
  */
  readVisitedPaths?: string[];
  /**
  1-based listing page cursor for `/ucf/News`.
  */
  readListingPage?: number;
  /**
  ISO timestamp when Read 1000 (chain complete) was observed — skip further work.
  */
  readArticlesCompletedAt?: string;
  /**
  Relay post uuid waiting for delete (create succeeded; delete not confirmed).
  */
  relayPendingDeleteId?: string;
  /**
  ISO timestamp when relay create/delete aborted (stuck delete).
  Empty/absent means not aborted.
  */
  relayPostsAbortedAt?: string;
  /**
  Short reason for the last relayPosts abort.
  */
  relayPostsAbortReason?: string;
  /**
  ISO timestamp of the last successful relay create (for AWA's ~60s cooldown).
  */
  relayLastCreateAt?: string;
  /**
  Numeric Relay content ids already attempted for thumbs-up reactions (FIFO).
  */
  relayReactedPostIds?: string[];
  /**
  1-based `/relay/my-feed/all/{page}?tag=7` cursor for reaction catch-up.
  */
  relayReactListingPage?: number;
  /**
  ISO timestamp when React to 100 Relays (chain complete) was observed.
  */
  relayReactionsCompletedAt?: string;
  /**
  ISO timestamp of the last successful thumbs-up reaction (pacing).
  */
  relayLastReactAt?: string;
  /**
  High-water count of successful thumbs-up reactions this catch-up.
  */
  relayReactCreditedCount?: number;
}

export function utcDateString(now = new Date()): string {
  return now.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function utcMonthString(now = new Date()): string {
  return now.toISOString().slice(0, 7); // YYYY-MM
}

function readOptionalString(
  record: Record<string, unknown>,
  key: string,
  options: { requireNonEmpty?: boolean } = {},
): string | undefined {
  const value = record[key];
  if (typeof value !== "string") {
    return undefined;
  }
  if (options.requireNonEmpty === true && value.length === 0) {
    return undefined;
  }
  return value;
}

function readOptionalFiniteNumber(
  record: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function assignOptionalString(
  target: AutomationCooldowns,
  key: keyof AutomationCooldowns,
  record: Record<string, unknown>,
  options: { requireNonEmpty?: boolean } = {},
): void {
  const value = readOptionalString(record, key, options);
  if (value !== undefined) {
    (target as Record<string, unknown>)[key] = value;
  }
}

function assignOptionalNumber(
  target: AutomationCooldowns,
  key:
    | "borderGalleryId"
    | "avatarGalleryId"
    | "watchListingPage"
    | "readListingPage"
    | "relayReactListingPage"
    | "relayReactCreditedCount",
  record: Record<string, unknown>,
): void {
  const value = readOptionalFiniteNumber(record, key);
  if (value !== undefined) {
    target[key] = value;
  }
}

function assignOptionalStringArray(
  target: AutomationCooldowns,
  key: "watchVisitedPaths" | "readVisitedPaths" | "relayReactedPostIds",
  record: Record<string, unknown>,
): void {
  const value = record[key];
  if (!Array.isArray(value)) {
    return;
  }
  const paths = value.filter(
    (entry): entry is string => typeof entry === "string" && entry.length > 0,
  );
  target[key] = paths;
}

export async function loadAutomationCooldowns(): Promise<AutomationCooldowns> {
  try {
    const raw: string | undefined = await GM.getValue(COOLDOWNS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || !parsed) return {};
    const p = parsed as Record<string, unknown>;
    const result: AutomationCooldowns = {};
    assignOptionalString(result, "borderRotatedDate", p);
    assignOptionalNumber(result, "borderGalleryId", p);
    assignOptionalString(result, "avatarRotatedDate", p);
    assignOptionalNumber(result, "avatarGalleryId", p);
    assignOptionalString(result, "aboutMeSubmittedMonth", p);
    assignOptionalString(result, "visitPagesDate", p);
    assignOptionalString(result, "watchVideosDate", p);
    assignOptionalString(result, "readArticlesDate", p);
    assignOptionalString(result, "gameVaultDate", p);
    assignOptionalStringArray(result, "watchVisitedPaths", p);
    assignOptionalNumber(result, "watchListingPage", p);
    assignOptionalString(result, "watchVideosCompletedAt", p, {
      requireNonEmpty: true,
    });
    assignOptionalStringArray(result, "readVisitedPaths", p);
    assignOptionalNumber(result, "readListingPage", p);
    assignOptionalString(result, "readArticlesCompletedAt", p, {
      requireNonEmpty: true,
    });
    assignOptionalString(result, "relayPendingDeleteId", p, {
      requireNonEmpty: true,
    });
    assignOptionalString(result, "relayPostsAbortedAt", p, {
      requireNonEmpty: true,
    });
    assignOptionalString(result, "relayPostsAbortReason", p, {
      requireNonEmpty: true,
    });
    assignOptionalString(result, "relayLastCreateAt", p, {
      requireNonEmpty: true,
    });
    assignOptionalStringArray(result, "relayReactedPostIds", p);
    assignOptionalNumber(result, "relayReactListingPage", p);
    assignOptionalString(result, "relayReactionsCompletedAt", p, {
      requireNonEmpty: true,
    });
    assignOptionalString(result, "relayLastReactAt", p, {
      requireNonEmpty: true,
    });
    assignOptionalNumber(result, "relayReactCreditedCount", p);
    return result;
  } catch {
    return {};
  }
}

export async function saveAutomationCooldowns(
  patch: Partial<AutomationCooldowns>,
): Promise<void> {
  const existing = await loadAutomationCooldowns();
  await GM.setValue(COOLDOWNS_KEY, JSON.stringify({ ...existing, ...patch }));
}

const DEFAULT_AUTOMATIONS: AchievementAutomationToggles = {
  visitPages: false,
  profileCosmetics: false,
  watchVideos: false,
  readArticles: false,
  gameVault: false,
  relayPosts: false,
  relayReactions: false,
};

export const defaultAchievementSettings: AchievementSettings = {
  runAutomatically: false,
  automations: { ...DEFAULT_AUTOMATIONS },
};

function isPartialSettings(value: unknown): value is Partial<AchievementSettings> {
  return typeof value === "object" && !!value;
}

function mergeAutomations(
  base: AchievementAutomationToggles,
  incoming: Partial<AchievementAutomationToggles> | undefined,
): AchievementAutomationToggles {
  if (!incoming) {
    return base;
  }
  const next = { ...base };
  for (const key of ACHIEVEMENT_AUTOMATION_KEYS) {
    if (typeof incoming[key] === "boolean") {
      next[key] = incoming[key];
    }
  }
  return next;
}

export async function getAchievementSettings(): Promise<AchievementSettings> {
  const raw: string | Partial<AchievementSettings> | undefined =
    await GM.getValue(SETTINGS_KEY);
  const settings: AchievementSettings = {
    runAutomatically: false,
    automations: { ...DEFAULT_AUTOMATIONS },
  };
  if (!raw) {
    return settings;
  }
  try {
    const parsedUnknown: unknown =
      typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!isPartialSettings(parsedUnknown)) {
      return settings;
    }
    if (typeof parsedUnknown.runAutomatically === "boolean") {
      settings.runAutomatically = parsedUnknown.runAutomatically;
    }
    settings.automations = mergeAutomations(
      settings.automations,
      parsedUnknown.automations,
    );
  } catch (error) {
    console.error("[Achievements] Error parsing settings:", error);
  }
  return settings;
}

export async function saveAchievementSettings(
  patch: {
    runAutomatically?: boolean;
    automations?: Partial<AchievementAutomationToggles>;
  },
): Promise<AchievementSettings> {
  const previous = await getAchievementSettings();
  const next: AchievementSettings = {
    runAutomatically:
      patch.runAutomatically ?? previous.runAutomatically,
    automations: patch.automations
      ? { ...previous.automations, ...patch.automations }
      : previous.automations,
  };
  await GM.setValue(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function areAchievementAutomationsEnabled(
  settings: AchievementSettings,
): boolean {
  return settings.runAutomatically;
}

export function isAchievementAutomationEnabled(
  settings: AchievementSettings,
  key: AchievementAutomationKey,
): boolean {
  return settings.runAutomatically && settings.automations[key];
}
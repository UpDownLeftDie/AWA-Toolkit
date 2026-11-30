import { GM } from '$';

import type { ArtifactTier } from './data';
import type { ActivityKey } from './siteState';

const SETTINGS_KEY = 'artifactOptimizerSettings';
const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const MS_PER_HOUR = MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MS_PER_SECOND;
const COOLDOWN_MS = HOURS_PER_DAY * MS_PER_HOUR;

/**
Hours before 00:00 UTC to keep free for Twitch / Time on Site by default.
*/
export const DEFAULT_UTC_DAILY_END_BUFFER_HOURS = 1;
/**
Raise this if a 24h lock ending in the evening is too tight to sit Twitch.
*/
export const MAX_UTC_DAILY_END_BUFFER_HOURS = 12;

/**
Default Open-stream title prefer pattern (case-insensitive RegExp source).
*/
export const DEFAULT_TWITCH_TITLE_PREFER_PATTERN = 'drops';

/**
Reorderable Open-stream soft rules (before random). Never-watch always excludes.
*/
export const TWITCH_PICK_RULES = [
  'preferred',
  'followed',
  'doubleArpTitle',
  'doubleArp',
  'title',
] as const;

export type TwitchPickRule = (typeof TWITCH_PICK_RULES)[number];

/**
Default soft-rule order: preferred → followed → 2×+title → 2× → title.
Both 2× rules prefer Hive/Nexus with unearned watch achievements when available.
*/
export const DEFAULT_TWITCH_PICK_RULE_ORDER: readonly TwitchPickRule[] = [
  ...TWITCH_PICK_RULES,
];

export const TWITCH_PICK_RULE_LABELS: Record<TwitchPickRule, string> = {
  preferred: 'Preferred list (top to bottom)',
  followed: 'Followed (needs Connect)',
  doubleArpTitle: '2× ARP + title match',
  doubleArp: '2× ARP (Featured / Hive / Nexus)',
  title: 'Title match',
};

export type ArtifactSlotPosition = 1 | 2 | 3;

export interface ActivityToggle {
  enabled: boolean;
  /**
  Relative weight / participation frequency multiplier (1 = full guide assumption).
  */
  frequency: number;
}

export interface ManualOwnedArtifact {
  familyId: string;
  tier: ArtifactTier;
  instanceId?: number;
  equippedPosition?: ArtifactSlotPosition;
}

export interface SlotCooldownEntry {
  position: ArtifactSlotPosition;
  changedAt: string;
  artifactInstanceId?: number;
  /**
  Invented from a Showroom lock icon when no API equip timestamp was known.
  Never refresh `changedAt` from later scrapes — only `recordSlotChange` may.
  */
  estimated?: boolean;
}

export interface ArtifactOptimizerSettings {
  activities: Record<ActivityKey, ActivityToggle>;
  /**
  Target list-price Game Vault claim (ARP); 0 = first claimable vault price. Not auction bids.
  */
  pendingVaultPurchaseArp: number;
  /**
  Manual fragment override; undefined = use scraped.
  */
  manualFragments?: number;
  /**
  Manual owned list; empty = use scraped only.
  */
  manualArtifacts: ManualOwnedArtifact[];
  /**
  Prefer scraped data when both exist.
  */
  preferScraped: boolean;
  slotCooldowns: SlotCooldownEntry[];
  /**
  Skip Game Vault discount recs for this rotation (`gameVaultCycleId`).
  */
  vaultDiscountDismissedCycle?: string;
  /**
  One-shot: promote ≥10% market-discount loadout until successfully equipped,
  then clear so the 24h lock is the shopping window.
  */
  marketplaceDiscountPriorityPending: boolean;
  /**
  Twitch logins for the Preferred soft rule (list order when that rule runs).
  */
  preferredTwitchStreamers: string[];
  /**
  Twitch logins that must never be opened by the stream picker (overrides preferred).
  */
  blockedTwitchStreamers: string[];
  /**
  Case-insensitive RegExp source matched against live stream titles when
  picking Open stream. Empty skips title tiers. Default `drops`.
  */
  twitchTitlePreferPattern: string;
  /**
  Soft Open-stream rule order. Never-watch always excludes; random is always last.
  */
  twitchPickRuleOrder: TwitchPickRule[];
  /**
  Hours before 00:00 UTC to keep free for Twitch / Time on Site. A 24h
  All-ARP% lock that would leave less leftover than this is treated as
  forcing those sits onto All-ARP% (usually a loss vs Twitch flats).
  */
  utcDailyEndBufferHours: number;
  /**
  OS desktop notifications via GM.notification for known times (recommended
  swap, vault open). An AWA tab must stay open to schedule them.
  */
  browserNotifications: boolean;
  /**
  Which events fire while `browserNotifications` is on. Missing keys default on.
  */
  notificationTypes: NotificationTypeToggles;
  /**
  Equip / upgrade / claim Battle Pass via AWA APIs. Off by default (use at
  your own risk). Missing saved values stay off so 2.0 installs opt in.
  */
  allowAccountActions: boolean;
  /**
  When Account actions is on, equip ready recommended swaps without asking.
  Off by default — burns 24h locks automatically. Nested under account actions.
  */
  autoEquipArtifacts: boolean;
  /**
  Show the Achievements helper (progress scrape + next unlock steps).
  Off by default. Automations are separate switches.
  */
  achievementsEnabled: boolean;
}

export const NOTIFICATION_TYPE_KEYS = [
  'swap',
  'community',
  'vault',
  'giveaways',
] as const;

export type NotificationTypeKey = (typeof NOTIFICATION_TYPE_KEYS)[number];

export type NotificationTypeToggles = Record<NotificationTypeKey, boolean>;

export const NOTIFICATION_TYPE_COPY: Record<
  NotificationTypeKey,
  { title: string; hint: string }
> = {
  swap: {
    title: 'Recommended swap',
    hint: 'When a better loadout is waiting on a 24h lock — not every unlock.',
  },
  community: {
    title: 'Community Event',
    hint: 'When community hours unlock pending ARP.',
  },
  vault: {
    title: 'Game Vault',
    hint: 'When the vault opens or new games appear.',
  },
  giveaways: {
    title: 'New giveaways',
    hint: 'Official Alienware key giveaways — not community giveaways.',
  },
};

const DEFAULT_NOTIFICATION_TYPES: NotificationTypeToggles = {
  swap: true,
  community: true,
  vault: true,
  giveaways: true,
};

const DEFAULT_ACTIVITIES: Record<ActivityKey, ActivityToggle> = {
  timeOnSite: { enabled: true, frequency: 1 },
  steamQuests: { enabled: true, frequency: 1 },
  watchTwitch: { enabled: true, frequency: 1 },
  dailyCalendar: { enabled: true, frequency: 1 },
  discordPoll: { enabled: true, frequency: 1 },
  dailyQuests: { enabled: true, frequency: 1 },
  steamCommunityEvent: { enabled: true, frequency: 1 },
};

export const defaultArtifactSettings: ArtifactOptimizerSettings = {
  activities: { ...DEFAULT_ACTIVITIES },
  pendingVaultPurchaseArp: 0,
  manualArtifacts: [],
  preferScraped: true,
  slotCooldowns: [],
  preferredTwitchStreamers: [],
  blockedTwitchStreamers: [],
  twitchTitlePreferPattern: DEFAULT_TWITCH_TITLE_PREFER_PATTERN,
  twitchPickRuleOrder: [...DEFAULT_TWITCH_PICK_RULE_ORDER],
  utcDailyEndBufferHours: DEFAULT_UTC_DAILY_END_BUFFER_HOURS,
  browserNotifications: false,
  notificationTypes: { ...DEFAULT_NOTIFICATION_TYPES },
  allowAccountActions: false,
  autoEquipArtifacts: false,
  achievementsEnabled: false,
  marketplaceDiscountPriorityPending: false,
};

function isPartialSettings(
  value: unknown,
): value is Partial<ArtifactOptimizerSettings> {
  return typeof value === 'object' && !!value;
}

function mergeActivities(
  base: Record<ActivityKey, ActivityToggle>,
  incoming: Partial<Record<ActivityKey, ActivityToggle>> | undefined,
): Record<ActivityKey, ActivityToggle> {
  if (!incoming) {
    return base;
  }
  const legacy = incoming as Partial<Record<ActivityKey, ActivityToggle>> & {
    communityEvent?: ActivityToggle;
  };
  const next = { ...base };
  // Older builds used `communityEvent` for Control Center daily/weekend quests.
  if (legacy.communityEvent && !legacy.dailyQuests) {
    next.dailyQuests = {
      enabled: legacy.communityEvent.enabled,
      frequency:
        typeof legacy.communityEvent.frequency === 'number'
          ? legacy.communityEvent.frequency
          : 1,
    };
  }
  for (const key of Object.keys(DEFAULT_ACTIVITIES) as ActivityKey[]) {
    const value = incoming[key];
    if (!value) {
      continue;
    }
    next[key] = {
      enabled: value.enabled,
      frequency: typeof value.frequency === 'number' ? value.frequency : 1,
    };
  }
  return next;
}

function parseStoredTwitchLogins(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const rawLogins = value.filter(
    (item): item is string => typeof item === 'string',
  );
  return parsePreferredTwitchStreamers(rawLogins.join('\n'));
}

function applyTwitchStreamerLists(
  settings: ArtifactOptimizerSettings,
  parsed: Partial<ArtifactOptimizerSettings>,
): void {
  const preferredLogins = parseStoredTwitchLogins(
    parsed.preferredTwitchStreamers,
  );
  if (preferredLogins) {
    settings.preferredTwitchStreamers = preferredLogins;
  }
  const blockedLogins = parseStoredTwitchLogins(parsed.blockedTwitchStreamers);
  if (blockedLogins) {
    settings.blockedTwitchStreamers = blockedLogins;
  }
  if (typeof parsed.twitchTitlePreferPattern === 'string') {
    settings.twitchTitlePreferPattern = normalizeTwitchTitlePreferPattern(
      parsed.twitchTitlePreferPattern,
    );
  }
  if (parsed.twitchPickRuleOrder !== undefined) {
    settings.twitchPickRuleOrder = normalizeTwitchPickRuleOrder(
      parsed.twitchPickRuleOrder,
    );
  }
}

function applyVaultDiscountDismissedCycle(
  settings: ArtifactOptimizerSettings,
  value: string | undefined,
): void {
  if (typeof value !== 'string') {
    return;
  }
  if (value) {
    settings.vaultDiscountDismissedCycle = value;
  } else {
    delete settings.vaultDiscountDismissedCycle;
  }
}

function applyParsedSettings(
  settings: ArtifactOptimizerSettings,
  parsed: Partial<ArtifactOptimizerSettings>,
): void {
  settings.activities = mergeActivities(settings.activities, parsed.activities);

  if (typeof parsed.pendingVaultPurchaseArp === 'number') {
    settings.pendingVaultPurchaseArp = parsed.pendingVaultPurchaseArp;
  }
  if (typeof parsed.manualFragments === 'number') {
    settings.manualFragments = parsed.manualFragments;
  }
  if (Array.isArray(parsed.manualArtifacts)) {
    settings.manualArtifacts = parsed.manualArtifacts;
  }
  if (typeof parsed.preferScraped === 'boolean') {
    settings.preferScraped = parsed.preferScraped;
  }
  if (Array.isArray(parsed.slotCooldowns)) {
    settings.slotCooldowns = parsed.slotCooldowns;
  }
  applyVaultDiscountDismissedCycle(
    settings,
    parsed.vaultDiscountDismissedCycle,
  );
  if (typeof parsed.marketplaceDiscountPriorityPending === 'boolean') {
    settings.marketplaceDiscountPriorityPending =
      parsed.marketplaceDiscountPriorityPending;
  }
  applyTwitchStreamerLists(settings, parsed);
  if (typeof parsed.utcDailyEndBufferHours === 'number') {
    settings.utcDailyEndBufferHours = clampUtcDailyEndBufferHours(
      parsed.utcDailyEndBufferHours,
    );
  }
  if (typeof parsed.browserNotifications === 'boolean') {
    settings.browserNotifications = parsed.browserNotifications;
  }
  if (typeof parsed.allowAccountActions === 'boolean') {
    settings.allowAccountActions = parsed.allowAccountActions;
  }
  if (typeof parsed.autoEquipArtifacts === 'boolean') {
    settings.autoEquipArtifacts = parsed.autoEquipArtifacts;
  }
  if (typeof parsed.achievementsEnabled === 'boolean') {
    settings.achievementsEnabled = parsed.achievementsEnabled;
  }
  settings.notificationTypes = mergeNotificationTypes(
    settings.notificationTypes,
    parsed.notificationTypes,
  );
}

function mergeNotificationTypes(
  base: NotificationTypeToggles,
  incoming: Partial<NotificationTypeToggles> | undefined,
): NotificationTypeToggles {
  if (!incoming) {
    return base;
  }
  const next = { ...base };
  for (const key of NOTIFICATION_TYPE_KEYS) {
    if (typeof incoming[key] === 'boolean') {
      next[key] = incoming[key];
    }
  }
  return next;
}

/**
Normalize a typed Twitch login / URL to a lowercase channel login.
*/
export function twitchLoginFromInput(value: string): string {
  let text = value.trim();
  if (!text) {
    return '';
  }
  text = text.replace(/^https?:\/\//i, '');
  text = text.replace(/^(www\.)?twitch\.tv\//i, '');
  text = text.replace(/^@/, '');
  const login = text.split(/[/?#]/, 1)[0] ?? '';
  return login.trim().toLowerCase();
}

/**
One login per line (commas also split). Duplicates are dropped, order kept.
*/
export function parsePreferredTwitchStreamers(raw: string): string[] {
  const logins: string[] = [];
  const seen = new Set<string>();
  for (const token of raw.split(/[\n,]+/)) {
    const login = twitchLoginFromInput(token);
    if (!login || seen.has(login)) {
      continue;
    }
    seen.add(login);
    logins.push(login);
  }
  return logins;
}

/**
Trim only. Empty means “no title prefer tiers” in the Open stream picker.
*/
export function normalizeTwitchTitlePreferPattern(raw: string): string {
  return raw.trim();
}

/**
Compile the saved pattern as a case-insensitive RegExp. Empty / invalid →
undefined (title prefer tiers skipped).
*/
export function compileTwitchTitlePreferRegex(
  pattern: string,
): RegExp | undefined {
  const source = normalizeTwitchTitlePreferPattern(pattern);
  if (!source) {
    return undefined;
  }
  try {
    return new RegExp(source, 'i');
  } catch {
    return undefined;
  }
}

function isTwitchPickRule(value: unknown): value is TwitchPickRule {
  return (
    typeof value === 'string' &&
    (TWITCH_PICK_RULES as readonly string[]).includes(value)
  );
}

/**
Keep each soft rule once, in the given order, then fill missing defaults.
`preferred` is prepended when missing so older saves keep preferred-first
behavior.
*/
export function normalizeTwitchPickRuleOrder(value: unknown): TwitchPickRule[] {
  const ordered: TwitchPickRule[] = [];
  const seen = new Set<TwitchPickRule>();
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!isTwitchPickRule(item) || seen.has(item)) {
        continue;
      }
      seen.add(item);
      ordered.push(item);
    }
  }
  for (const rule of DEFAULT_TWITCH_PICK_RULE_ORDER) {
    if (seen.has(rule)) {
      continue;
    }
    seen.add(rule);
    if (rule === 'preferred') {
      ordered.unshift(rule);
      continue;
    }
    ordered.push(rule);
  }
  return ordered;
}

export function clampUtcDailyEndBufferHours(hours: number): number {
  return Number.isFinite(hours)
    ? Math.min(MAX_UTC_DAILY_END_BUFFER_HOURS, Math.max(0, hours))
    : DEFAULT_UTC_DAILY_END_BUFFER_HOURS;
}

export function utcDailyEndBufferMs(
  settings: ArtifactOptimizerSettings,
): number {
  return (
    clampUtcDailyEndBufferHours(settings.utcDailyEndBufferHours) * MS_PER_HOUR
  );
}

export async function getArtifactSettings(): Promise<ArtifactOptimizerSettings> {
  const raw: string | Partial<ArtifactOptimizerSettings> | undefined =
    await GM.getValue(SETTINGS_KEY);
  const settings: ArtifactOptimizerSettings = {
    ...defaultArtifactSettings,
    activities: { ...DEFAULT_ACTIVITIES },
    manualArtifacts: [],
    slotCooldowns: [],
    preferredTwitchStreamers: [],
    blockedTwitchStreamers: [],
    twitchTitlePreferPattern: DEFAULT_TWITCH_TITLE_PREFER_PATTERN,
    twitchPickRuleOrder: [...DEFAULT_TWITCH_PICK_RULE_ORDER],
    notificationTypes: { ...DEFAULT_NOTIFICATION_TYPES },
  };

  if (!raw) {
    return settings;
  }

  try {
    const parsedUnknown: unknown =
      typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!isPartialSettings(parsedUnknown)) {
      return settings;
    }
    applyParsedSettings(settings, parsedUnknown);
  } catch (error) {
    console.error('[Artifact Optimizer] Error parsing settings:', error);
  }

  return settings;
}

export async function saveArtifactSettings(
  patch: Partial<ArtifactOptimizerSettings>,
): Promise<ArtifactOptimizerSettings> {
  const previous = await getArtifactSettings();
  const next: ArtifactOptimizerSettings = {
    ...previous,
    ...patch,
    activities: patch.activities
      ? { ...previous.activities, ...patch.activities }
      : previous.activities,
    notificationTypes: patch.notificationTypes
      ? { ...previous.notificationTypes, ...patch.notificationTypes }
      : previous.notificationTypes,
    utcDailyEndBufferHours: clampUtcDailyEndBufferHours(
      patch.utcDailyEndBufferHours ?? previous.utcDailyEndBufferHours,
    ),
  };
  await GM.setValue(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

function findCooldownEntry(
  settings: ArtifactOptimizerSettings,
  position: ArtifactSlotPosition,
): SlotCooldownEntry | undefined {
  return settings.slotCooldowns.find((entry) => entry.position === position);
}

export function isSlotOnCooldown(
  settings: ArtifactOptimizerSettings,
  position: ArtifactSlotPosition,
  now = Date.now(),
): boolean {
  return cooldownRemainingMs(settings, position, now) > 0;
}

/**
Showroom lock icons are the source of truth for whether a slot is locked —
same role the ARP Log has for Discord Poll / calendar completion.
GM `slotCooldowns` never invent a lock; they only answer "how long left?"
after the showroom says locked.
*/
export function isShowroomSlotLocked(
  position: ArtifactSlotPosition,
  options: {
    slotLocks?: Partial<Record<ArtifactSlotPosition, boolean>>;
    equippedSlotLocked?: boolean;
  } = {},
): boolean {
  return options.equippedSlotLocked ?? options.slotLocks?.[position] === true;
}

/**
Remaining cooldown ms for UI / wait math. Always 0 when the showroom says
the slot is unlocked — even if a stale GM timer still exists.
*/
export function showroomCooldownRemainingMs(
  settings: ArtifactOptimizerSettings,
  position: ArtifactSlotPosition,
  options: {
    slotLocks?: Partial<Record<ArtifactSlotPosition, boolean>>;
    equippedSlotLocked?: boolean;
    now?: number;
  } = {},
): number {
  return isShowroomSlotLocked(position, options)
    ? cooldownRemainingMs(settings, position, options.now)
    : 0;
}

export function cooldownRemainingMs(
  settings: ArtifactOptimizerSettings,
  position: ArtifactSlotPosition,
  now = Date.now(),
): number {
  const entry = findCooldownEntry(settings, position);
  if (!entry) {
    return 0;
  }
  const changedAt = Date.parse(entry.changedAt);
  return Number.isNaN(changedAt)
    ? 0
    : Math.max(0, COOLDOWN_MS - (now - changedAt));
}

/**
Showroom still paints a lock after the local 24h timer elapsed — AWA's
stuck-lock bug. Distinct from an unknown-duration lock (no GM entry).
*/
export function hasElapsedShowroomLock(
  settings: ArtifactOptimizerSettings,
  slotLocks: Partial<Record<ArtifactSlotPosition, boolean>> | undefined,
  now = Date.now(),
): boolean {
  if (!slotLocks) {
    return false;
  }
  return ([1, 2, 3] as const).some((position) => {
    return (
      slotLocks[position] === true &&
      findCooldownEntry(settings, position) !== undefined &&
      cooldownRemainingMs(settings, position, now) <= 0
    );
  });
}

/**
True when every Showroom-locked slot has an elapsed local timer — safe to try
the Megumin 0-frag unstick. False while any locked slot still has time left
(normal cooldown; upgrade API will reject).
*/
export function areAllLockedSlotsElapsed(
  settings: ArtifactOptimizerSettings,
  slotLocks: Partial<Record<ArtifactSlotPosition, boolean>> | undefined,
  now = Date.now(),
): boolean {
  if (!slotLocks) {
    return false;
  }
  const locked = ([1, 2, 3] as const).filter(
    (position) => slotLocks[position] === true,
  );
  if (locked.length === 0) {
    return false;
  }
  return locked.every((position) => {
    return (
      findCooldownEntry(settings, position) !== undefined &&
      cooldownRemainingMs(settings, position, now) <= 0
    );
  });
}

/**
Megumin FAQ fallback when AWA's 24h lock icon doesn't clear after 24h.
*/
export const STUCK_SLOT_LOCK_HINT =
  'Still stuck after Refresh? Upgrade a maxed artifact manually (Warrior Script) — 0 fragments';

export async function recordSlotChange(
  position: ArtifactSlotPosition,
  artifactInstanceId?: number,
): Promise<void> {
  const settings = await getArtifactSettings();
  const rest = settings.slotCooldowns.filter(
    (entry) => entry.position !== position,
  );
  const entry: SlotCooldownEntry = {
    position,
    changedAt: new Date().toISOString(),
  };
  if (artifactInstanceId !== undefined) {
    entry.artifactInstanceId = artifactInstanceId;
  }
  rest.push(entry);
  await saveArtifactSettings({ slotCooldowns: rest });
}

const SLOT_POSITIONS: ArtifactSlotPosition[] = [1, 2, 3];

function isCompleteSlotLockMap(
  slotLocks: Partial<Record<ArtifactSlotPosition, boolean>>,
): slotLocks is Record<ArtifactSlotPosition, boolean> {
  return SLOT_POSITIONS.every(
    (position) => typeof slotLocks[position] === 'boolean',
  );
}

/**
Align GM remaining-time timers with Showroom lock icons.

Showroom is source of truth for locked vs open (like ARP Log for caps).
Local `changedAt` only stores duration for slots the showroom still locks:
- Unlocked → drop any local timer
- Locked + existing timer → keep measured/estimated clock
- Locked + no timer → one-time estimated 24h from now
*/
export async function syncSlotLocksFromScrape(
  slotLocks: Partial<Record<ArtifactSlotPosition, boolean>>,
  now = Date.now(),
): Promise<void> {
  const settings = await getArtifactSettings();
  const previous = settings.slotCooldowns;
  const next: SlotCooldownEntry[] = [];

  for (const position of SLOT_POSITIONS) {
    if (slotLocks[position] !== true) {
      continue;
    }
    const existing = previous.find((entry) => entry.position === position);
    if (existing) {
      next.push(existing);
      continue;
    }
    next.push({
      position,
      changedAt: new Date(now).toISOString(),
      estimated: true,
    });
  }

  // Incomplete scrapes (missing keys) must not wipe timers for omitted slots.
  if (!isCompleteSlotLockMap(slotLocks)) {
    for (const entry of previous) {
      if (
        slotLocks[entry.position] !== false &&
        next.every((row) => row.position === entry.position)
      ) {
        next.push(entry);
      }
    }
  }

  const previousKey = JSON.stringify(previous);
  const nextKey = JSON.stringify(next);
  if (previousKey !== nextKey) {
    await saveArtifactSettings({ slotCooldowns: next });
  }
}

export function isNotificationTypeEnabled(
  settings: ArtifactOptimizerSettings,
  key: NotificationTypeKey,
): boolean {
  return settings.notificationTypes[key];
}

export function areAccountActionsEnabled(
  settings: ArtifactOptimizerSettings,
): boolean {
  return settings.allowAccountActions;
}

/**
Ready loadout swaps equip without confirm. Requires Account actions.
*/
export function isAutoEquipEnabled(
  settings: ArtifactOptimizerSettings,
): boolean {
  return settings.allowAccountActions && settings.autoEquipArtifacts;
}

/**
Achievements helper feature flag. User still needs `achievementsEnabled`.
*/
// eslint-disable-next-line @typescript-eslint/no-inferrable-types
export const isAchievementsHelperFeatureEnabled: boolean = true;

export function areAchievementsEnabled(
  settings: ArtifactOptimizerSettings,
): boolean {
  return isAchievementsHelperFeatureEnabled && settings.achievementsEnabled;
}

export { COOLDOWN_MS };

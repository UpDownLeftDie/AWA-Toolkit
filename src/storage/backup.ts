import { GM } from '$';

import {
  type AchievementSettings,
  type AutomationCooldowns,
  getAchievementSettings,
  loadAutomationCooldowns,
  saveAchievementSettings,
} from '../achievements/settings';
import { appendVisitedPaths } from '../achievements/visitBatch';
import {
  type ArtifactOptimizerSettings,
  type ArtifactSlotPosition,
  type SlotCooldownEntry,
  getArtifactSettings,
  saveArtifactSettings,
} from '../artifacts/settings';
import {
  type FilterSettings,
  getSettings as getFilterSettings,
  saveSettings as saveFilterSettings,
} from '../siteFilters/settings';

export const BACKUP_SCHEMA_VERSION = 1;

/**
GM keys included in export/import. Excludes Twitch auth, notify log, and
scrape/TTL caches that race or thrash when two PCs run at once.
*/
export const BACKUP_VALUE_KEYS = [
  'artifactOptimizerSettings',
  'achievementSettings',
  'achievementCooldowns',
  'filterSettings',
  'ucfReadingMode',
  'ucfClassicTables',
] as const;

export type BackupValueKey = (typeof BACKUP_VALUE_KEYS)[number];

export interface ToolkitBackup {
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  appVersion: string;
  exportedAt: string;
  values: Partial<Record<BackupValueKey, unknown>>;
}

const UCF_READING_KEY = 'ucfReadingMode';
const UCF_TABLES_KEY = 'ucfClassicTables';
const ACHIEVEMENT_COOLDOWNS_KEY = 'achievementCooldowns';

// Artifact slots are always 1–3 on AWA.
const SLOT_POSITIONS = new Set<ArtifactSlotPosition>([
  1,
  // eslint-disable-next-line no-magic-numbers -- slot index
  2,
  // eslint-disable-next-line no-magic-numbers -- slot index
  3,
]);

const ISO_DATE_PREFIX_LENGTH = 10;
const JSON_INDENT_SPACES = 2;

type AchievementDateKey =
  | 'aboutMeSubmittedMonth'
  | 'visitPagesDate'
  | 'watchVideosDate'
  | 'readArticlesDate'
  | 'gameVaultDate'
  | 'watchVideosCompletedAt'
  | 'readArticlesCompletedAt'
  | 'relayLastCreateAt'
  | 'relayReactionsCompletedAt'
  | 'relayLastReactAt';

type AchievementMaxNumberKey =
  | 'watchListingPage'
  | 'readListingPage'
  | 'relayReactListingPage'
  | 'relayReactCreditedCount';

type AchievementPathKey =
  | 'watchVisitedPaths'
  | 'readVisitedPaths'
  | 'relayReactedPostIds';

const ACHIEVEMENT_DATE_KEYS: readonly AchievementDateKey[] = [
  'aboutMeSubmittedMonth',
  'visitPagesDate',
  'watchVideosDate',
  'readArticlesDate',
  'gameVaultDate',
  'watchVideosCompletedAt',
  'readArticlesCompletedAt',
  'relayLastCreateAt',
  'relayReactionsCompletedAt',
  'relayLastReactAt',
];

const ACHIEVEMENT_MAX_NUMBER_KEYS: readonly AchievementMaxNumberKey[] = [
  'watchListingPage',
  'readListingPage',
  'relayReactListingPage',
  'relayReactCreditedCount',
];

const ACHIEVEMENT_PATH_KEYS: readonly AchievementPathKey[] = [
  'watchVisitedPaths',
  'readVisitedPaths',
  'relayReactedPostIds',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function resolveAppVersion(override?: string): string {
  if (override !== undefined && override.length > 0) {
    return override;
  }
  try {
    const version = GM_info.script.version;
    if (typeof version === 'string' && version.length > 0) {
      return version;
    }
  } catch {
    // GM_info unavailable in some test / stub environments.
  }
  return 'unknown';
}

function changedAtMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

function cloneSlotCooldown(entry: SlotCooldownEntry): SlotCooldownEntry {
  const next: SlotCooldownEntry = {
    position: entry.position,
    changedAt: entry.changedAt,
  };
  if (entry.artifactInstanceId !== undefined) {
    next.artifactInstanceId = entry.artifactInstanceId;
  }
  if (entry.estimated === true) {
    next.estimated = true;
  }
  return next;
}

/**
Per-slot pick: measured beats estimated; if tied, older `changedAt` wins
(closer to the real equip — never invent a fresh 24h).
*/
export function pickSlotCooldown(
  local: SlotCooldownEntry | undefined,
  imported: SlotCooldownEntry | undefined,
): SlotCooldownEntry | undefined {
  if (!local) {
    return imported ? cloneSlotCooldown(imported) : undefined;
  }
  if (!imported) {
    return cloneSlotCooldown(local);
  }
  const isLocalEstimated = local.estimated === true;
  const isImportedEstimated = imported.estimated === true;
  if (!isLocalEstimated && isImportedEstimated) {
    return cloneSlotCooldown(local);
  }
  if (isLocalEstimated && !isImportedEstimated) {
    return cloneSlotCooldown(imported);
  }
  const winner =
    changedAtMs(local.changedAt) <= changedAtMs(imported.changedAt)
      ? local
      : imported;
  return cloneSlotCooldown(winner);
}

export function mergeSlotCooldowns(
  local: readonly SlotCooldownEntry[],
  imported: readonly SlotCooldownEntry[],
): SlotCooldownEntry[] {
  const result: SlotCooldownEntry[] = [];
  for (const position of SLOT_POSITIONS) {
    const picked = pickSlotCooldown(
      local.find((entry) => entry.position === position),
      imported.find((entry) => entry.position === position),
    );
    if (picked) {
      result.push(picked);
    }
  }
  return result;
}

function laterString(
  a: string | undefined,
  b: string | undefined,
): string | undefined {
  if (a === undefined || a.length === 0) {
    return b !== undefined && b.length > 0 ? b : undefined;
  }
  if (b === undefined || b.length === 0) {
    return a;
  }
  return a >= b ? a : b;
}

function maxFiniteNumber(
  a: number | undefined,
  b: number | undefined,
): number | undefined {
  if (a === undefined) {
    return b;
  }
  if (b === undefined) {
    return a;
  }
  return Math.max(a, b);
}

function firstNonEmptyString(
  preferred: string | undefined,
  fallback: string | undefined,
): string | undefined {
  if (preferred !== undefined && preferred.length > 0) {
    return preferred;
  }
  if (fallback !== undefined && fallback.length > 0) {
    return fallback;
  }
  return undefined;
}

function galleryIdForWinningDate(options: {
  winningDate: string | undefined;
  localDate: string | undefined;
  localId: number | undefined;
  importedDate: string | undefined;
  importedId: number | undefined;
}): number | undefined {
  const { winningDate, localDate, localId, importedDate, importedId } =
    options;
  if (
    winningDate !== undefined &&
    winningDate === localDate &&
    localId !== undefined
  ) {
    return localId;
  }
  if (
    winningDate !== undefined &&
    winningDate === importedDate &&
    importedId !== undefined
  ) {
    return importedId;
  }
  return maxFiniteNumber(localId, importedId);
}

function mergeCosmeticRotation(
  next: AutomationCooldowns,
  options: {
    dateKey: 'borderRotatedDate' | 'avatarRotatedDate';
    galleryKey: 'borderGalleryId' | 'avatarGalleryId';
    local: AutomationCooldowns;
    imported: AutomationCooldowns;
  },
): void {
  const localDate = options.local[options.dateKey];
  const importedDate = options.imported[options.dateKey];
  const winningDate = laterString(localDate, importedDate);
  if (winningDate !== undefined) {
    next[options.dateKey] = winningDate;
  }
  const galleryId = galleryIdForWinningDate({
    winningDate,
    localDate,
    localId: options.local[options.galleryKey],
    importedDate,
    importedId: options.imported[options.galleryKey],
  });
  if (galleryId !== undefined) {
    next[options.galleryKey] = galleryId;
  }
}

function mergeRelayAbortFields(
  next: AutomationCooldowns,
  local: AutomationCooldowns,
  imported: AutomationCooldowns,
): void {
  const abortAt = laterString(
    local.relayPostsAbortedAt,
    imported.relayPostsAbortedAt,
  );
  if (abortAt === undefined) {
    return;
  }
  next.relayPostsAbortedAt = abortAt;
  let reason: string | undefined;
  if (
    abortAt === local.relayPostsAbortedAt &&
    local.relayPostsAbortReason !== undefined
  ) {
    reason = local.relayPostsAbortReason;
  } else if (
    abortAt === imported.relayPostsAbortedAt &&
    imported.relayPostsAbortReason !== undefined
  ) {
    reason = imported.relayPostsAbortReason;
  } else {
    reason = local.relayPostsAbortReason ?? imported.relayPostsAbortReason;
  }
  if (reason !== undefined && reason.length > 0) {
    next.relayPostsAbortReason = reason;
  }
}

function assignLaterDates(
  next: AutomationCooldowns,
  local: AutomationCooldowns,
  imported: AutomationCooldowns,
): void {
  for (const key of ACHIEVEMENT_DATE_KEYS) {
    const value = laterString(local[key], imported[key]);
    if (value !== undefined) {
      next[key] = value;
    }
  }
}

function assignMaxNumbers(
  next: AutomationCooldowns,
  local: AutomationCooldowns,
  imported: AutomationCooldowns,
): void {
  for (const key of ACHIEVEMENT_MAX_NUMBER_KEYS) {
    const value = maxFiniteNumber(local[key], imported[key]);
    if (value !== undefined) {
      next[key] = value;
    }
  }
}

function assignPathUnions(
  next: AutomationCooldowns,
  local: AutomationCooldowns,
  imported: AutomationCooldowns,
): void {
  for (const key of ACHIEVEMENT_PATH_KEYS) {
    const merged = appendVisitedPaths(local[key], imported[key] ?? []);
    if (merged.length > 0) {
      next[key] = merged;
    }
  }
}

/**
Field-wise merge favoring “already done” so a fresh PC inherits progress and
a busier PC does not re-enable same-day work.
*/
export function mergeAchievementCooldowns(
  local: AutomationCooldowns,
  imported: AutomationCooldowns,
): AutomationCooldowns {
  const next: AutomationCooldowns = {};
  assignLaterDates(next, local, imported);
  assignMaxNumbers(next, local, imported);
  assignPathUnions(next, local, imported);
  mergeCosmeticRotation(next, {
    dateKey: 'borderRotatedDate',
    galleryKey: 'borderGalleryId',
    local,
    imported,
  });
  mergeCosmeticRotation(next, {
    dateKey: 'avatarRotatedDate',
    galleryKey: 'avatarGalleryId',
    local,
    imported,
  });
  // Pending delete is machine-local hazard — keep local if set, else imported.
  const pending = firstNonEmptyString(
    local.relayPendingDeleteId,
    imported.relayPendingDeleteId,
  );
  if (pending !== undefined) {
    next.relayPendingDeleteId = pending;
  }
  mergeRelayAbortFields(next, local, imported);
  return next;
}

function isSlotCooldownEntry(value: unknown): value is SlotCooldownEntry {
  if (!isRecord(value)) {
    return false;
  }
  const position = value.position;
  return (
    SLOT_POSITIONS.has(position as ArtifactSlotPosition) &&
    typeof value.changedAt === 'string' &&
    value.changedAt.length > 0
  );
}

function slotCooldownsFromUnknown(value: unknown): SlotCooldownEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry) => isSlotCooldownEntry(entry))
    .map((entry) => cloneSlotCooldown(entry));
}

/**
Validate and normalize a parsed JSON backup. Throws on unsupported schema.
*/
export function parseBackupPayload(raw: unknown): ToolkitBackup {
  if (!isRecord(raw)) {
    throw new Error('Backup must be a JSON object.');
  }
  const schemaVersion = raw.schemaVersion;
  if (schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported backup schemaVersion ${String(schemaVersion)} (expected ${String(BACKUP_SCHEMA_VERSION)}).`,
    );
  }
  const valuesRaw = raw.values;
  if (!isRecord(valuesRaw)) {
    throw new Error('Backup values must be an object.');
  }
  const values: Partial<Record<BackupValueKey, unknown>> = {};
  for (const key of BACKUP_VALUE_KEYS) {
    if (Object.hasOwn(valuesRaw, key)) {
      values[key] = valuesRaw[key];
    }
  }
  const appVersion =
    typeof raw.appVersion === 'string' && raw.appVersion.length > 0
      ? raw.appVersion
      : 'unknown';
  const exportedAt =
    typeof raw.exportedAt === 'string' && raw.exportedAt.length > 0
      ? raw.exportedAt
      : new Date().toISOString();
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion,
    exportedAt,
    values,
  };
}

async function readUcfFlag(key: string): Promise<boolean | undefined> {
  const raw: unknown = await GM.getValue(key);
  if (raw === undefined || raw === '') {
    return undefined;
  }
  if (typeof raw === 'boolean') {
    return raw;
  }
  if (raw === 'true' || raw === '1') {
    return true;
  }
  if (raw === 'false' || raw === '0') {
    return false;
  }
  return undefined;
}

/**
Build a versioned backup of sync-safe GM values.
*/
export async function exportBackup(options?: {
  appVersion?: string;
  now?: Date;
}): Promise<ToolkitBackup> {
  const [
    artifactSettings,
    achievementSettings,
    achievementCooldowns,
    filterSettings,
    ucfReadingMode,
    ucfClassicTables,
  ] = await Promise.all([
    getArtifactSettings(),
    getAchievementSettings(),
    loadAutomationCooldowns(),
    getFilterSettings(),
    readUcfFlag(UCF_READING_KEY),
    readUcfFlag(UCF_TABLES_KEY),
  ]);

  const values: Partial<Record<BackupValueKey, unknown>> = {
    artifactOptimizerSettings: artifactSettings,
    achievementSettings,
    achievementCooldowns,
    filterSettings,
  };
  if (ucfReadingMode !== undefined) {
    values.ucfReadingMode = ucfReadingMode;
  }
  if (ucfClassicTables !== undefined) {
    values.ucfClassicTables = ucfClassicTables;
  }

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: resolveAppVersion(options?.appVersion),
    exportedAt: (options?.now ?? new Date()).toISOString(),
    values,
  };
}

function downloadFileName(backup: ToolkitBackup): string {
  const day = backup.exportedAt.slice(0, ISO_DATE_PREFIX_LENGTH);
  return day.length === ISO_DATE_PREFIX_LENGTH
    ? `awa-toolkit-backup-${day}.json`
    : 'awa-toolkit-backup.json';
}

/**
Trigger a browser download of the backup JSON.
*/
export function downloadBackupJson(backup: ToolkitBackup): void {
  const blob = new Blob(
    [`${JSON.stringify(backup, undefined, JSON_INDENT_SPACES)}\n`],
    {
      type: 'application/json',
    },
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = downloadFileName(backup);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

async function importArtifactSettings(raw: unknown): Promise<void> {
  if (!isRecord(raw)) {
    return;
  }
  const local = await getArtifactSettings();
  const importedCooldowns = slotCooldownsFromUnknown(raw.slotCooldowns);
  const patch: Partial<ArtifactOptimizerSettings> = {
    ...(raw as Partial<ArtifactOptimizerSettings>),
    slotCooldowns: mergeSlotCooldowns(
      local.slotCooldowns,
      importedCooldowns,
    ),
  };
  await saveArtifactSettings(patch);
}

async function importAchievementSettings(raw: unknown): Promise<void> {
  if (!isRecord(raw)) {
    return;
  }
  const patch: {
    runAutomatically?: boolean;
    automations?: AchievementSettings['automations'];
  } = {};
  if (typeof raw.runAutomatically === 'boolean') {
    patch.runAutomatically = raw.runAutomatically;
  }
  if (isRecord(raw.automations)) {
    patch.automations = raw.automations as AchievementSettings['automations'];
  }
  if (
    patch.runAutomatically === undefined &&
    patch.automations === undefined
  ) {
    return;
  }
  await saveAchievementSettings(patch);
}

async function importAchievementCooldowns(raw: unknown): Promise<void> {
  if (!isRecord(raw)) {
    return;
  }
  const local = await loadAutomationCooldowns();
  const imported: AutomationCooldowns = raw;
  const merged = mergeAchievementCooldowns(local, imported);
  await GM.setValue(ACHIEVEMENT_COOLDOWNS_KEY, JSON.stringify(merged));
}

async function importFilterSettings(raw: unknown): Promise<void> {
  if (!isRecord(raw)) {
    return;
  }
  const patch: Partial<FilterSettings> = raw;
  await saveFilterSettings(patch);
}

async function importUcfFlag(key: string, raw: unknown): Promise<void> {
  if (typeof raw !== 'boolean') {
    return;
  }
  await GM.setValue(key, raw);
}

export interface ImportBackupResult {
  appliedKeys: BackupValueKey[];
}

/**
Apply a validated backup. Slot / achievement cooldowns merge; prefs replace.
*/
export async function importBackup(
  payload: unknown,
): Promise<ImportBackupResult> {
  const backup = parseBackupPayload(payload);
  const appliedKeys: BackupValueKey[] = [];
  const { values } = backup;

  if (values.artifactOptimizerSettings !== undefined) {
    await importArtifactSettings(values.artifactOptimizerSettings);
    appliedKeys.push('artifactOptimizerSettings');
  }
  if (values.achievementSettings !== undefined) {
    await importAchievementSettings(values.achievementSettings);
    appliedKeys.push('achievementSettings');
  }
  if (values.achievementCooldowns !== undefined) {
    await importAchievementCooldowns(values.achievementCooldowns);
    appliedKeys.push('achievementCooldowns');
  }
  if (values.filterSettings !== undefined) {
    await importFilterSettings(values.filterSettings);
    appliedKeys.push('filterSettings');
  }
  if (values.ucfReadingMode !== undefined) {
    await importUcfFlag(UCF_READING_KEY, values.ucfReadingMode);
    appliedKeys.push('ucfReadingMode');
  }
  if (values.ucfClassicTables !== undefined) {
    await importUcfFlag(UCF_TABLES_KEY, values.ucfClassicTables);
    appliedKeys.push('ucfClassicTables');
  }

  return { appliedKeys };
}

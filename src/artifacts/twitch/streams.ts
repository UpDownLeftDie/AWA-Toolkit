import { GM } from '$';

import { getValidAccessToken } from './auth';
import {
  TWITCH_MANUAL_REFRESH_MIN_AGE_MS,
  type TwitchCacheRefreshResult,
} from './constants';
import { helixGetData } from './helix';

interface HelixStream {
  user_login: string;
  title: string;
  game_name?: string;
}

interface HelixUser {
  id: string;
  login: string;
}

interface HelixChannel {
  broadcaster_login: string;
  title: string;
  game_name: string;
}

export interface TwitchStreamHelixInfo {
  title: string;
  game: string;
}

interface StreamCacheEntry extends TwitchStreamHelixInfo {
  at: number;
}

interface PersistedStreamCache {
  version: 3;
  entries: Record<string, StreamCacheEntry>;
}

const BATCH_SIZE = 100;
const TITLE_CACHE_KEY = 'twitchStreamTitles';
/**
Fresh live payloads (title and/or game) are reused this long.
*/
const TITLE_CACHE_TTL_MS = 15 * 60 * 1000;

const titleCache: {
  hydrated: boolean;
  entries: Map<string, StreamCacheEntry>;
  persistTimer: ReturnType<typeof setTimeout> | undefined;
  inFlight: Promise<void> | undefined;
  inFlightKey: string;
} = {
  hydrated: false,
  entries: new Map(),
  persistTimer: undefined,
  inFlight: undefined,
  inFlightKey: '',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeStreamCacheEntry(
  value: unknown,
): StreamCacheEntry | undefined {
  if (!isRecord(value) || typeof value.title !== 'string' || typeof value.at !== 'number') {
    return undefined;
  }
  return {
    title: value.title,
    game: typeof value.game === 'string' ? value.game : '',
    at: value.at,
  };
}

function isPersistedStreamCache(value: unknown): value is PersistedStreamCache {
  if (!isRecord(value) || value.version !== 3 || !isRecord(value.entries)) {
    return false;
  }
  return Object.values(value.entries).every(
    (entry) => normalizeStreamCacheEntry(entry) !== undefined,
  );
}

function hasLivePayload(entry: StreamCacheEntry): boolean {
  return Boolean(entry.title.trim() || entry.game.trim());
}

/**
Only real Helix payloads are cached. Empty misses are not stored — missing UI
rows keep fetching until Helix returns data.
*/
function isEntryFresh(entry: StreamCacheEntry, now = Date.now()): boolean {
  return hasLivePayload(entry) && now - entry.at < TITLE_CACHE_TTL_MS;
}

function loadEntriesFromUnknown(
  parsed: unknown,
): Map<string, StreamCacheEntry> {
  // v3 only — older shapes (global TTL / title-only) are dropped so game_name
  // and empty-miss retries aren't stuck behind a stale "fresh" payload.
  if (!isPersistedStreamCache(parsed)) {
    return new Map();
  }
  const entries = new Map<string, StreamCacheEntry>();
  for (const [login, raw] of Object.entries(parsed.entries)) {
    const entry = normalizeStreamCacheEntry(raw);
    if (!entry || !isEntryFresh(entry)) {
      continue;
    }
    entries.set(login, entry);
  }
  return entries;
}

async function hydrateTitleCacheFromGm(): Promise<void> {
  if (titleCache.hydrated) {
    return;
  }
  titleCache.hydrated = true;
  const raw = await GM.getValue(TITLE_CACHE_KEY, '');
  if (typeof raw !== 'string' || raw.length === 0) {
    return;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    titleCache.entries = loadEntriesFromUnknown(parsed);
  } catch {
    // Ignore corrupt cache.
  }
}

function schedulePersistTitleCache(): void {
  if (titleCache.persistTimer !== undefined) {
    clearTimeout(titleCache.persistTimer);
  }
  titleCache.persistTimer = setTimeout(() => {
    titleCache.persistTimer = undefined;
    const payload: PersistedStreamCache = {
      version: 3,
      entries: Object.fromEntries(titleCache.entries),
    };
    void GM.setValue(TITLE_CACHE_KEY, JSON.stringify(payload));
  }, 250);
}

function normalizeLogins(logins: readonly string[]): string[] {
  return [
    ...new Set(
      logins.map((login) => login.trim().toLowerCase()).filter(Boolean),
    ),
  ];
}

function infoFromCache(
  logins: readonly string[],
): Map<string, TwitchStreamHelixInfo> {
  const info = new Map<string, TwitchStreamHelixInfo>();
  for (const login of logins) {
    const entry = titleCache.entries.get(login);
    if (!entry || !hasLivePayload(entry)) {
      continue;
    }
    info.set(login, { title: entry.title, game: entry.game });
  }
  return info;
}

function loginsNeedingFetch(logins: readonly string[]): string[] {
  const now = Date.now();
  return logins.filter((login) => {
    const entry = titleCache.entries.get(login);
    if (!entry || !hasLivePayload(entry)) {
      // Drop empty leftovers so they never block a refetch.
      if (entry && !hasLivePayload(entry)) {
        titleCache.entries.delete(login);
      }
      return true;
    }
    return !isEntryFresh(entry, now);
  });
}

function setStreamEntry(
  login: string,
  title: string,
  game: string,
  at = Date.now(),
): void {
  titleCache.entries.set(login, { title, game, at });
}

/**
`/streams` omits channels filtered by the token owner's content preferences
(mature / CCL). `/channels` still returns title + game for those broadcasters.
*/
async function fillMissingFromChannels(
  accessToken: string,
  logins: readonly string[],
  at: number,
): Promise<void> {
  if (logins.length === 0) {
    return;
  }
  const userQuery = logins
    .map((login) => `login=${encodeURIComponent(login)}`)
    .join('&');
  const users = await helixGetData<HelixUser>(
    `/users?${userQuery}`,
    accessToken,
  );
  const idByLogin = new Map<string, string>();
  for (const user of users.data) {
    const login = user.login.toLowerCase();
    if (!login || !user.id) {
      continue;
    }
    idByLogin.set(login, user.id);
  }
  const ids = idByLogin.values().toArray();
  if (ids.length === 0) {
    return;
  }
  const channelQuery = ids
    .map((id) => `broadcaster_id=${encodeURIComponent(id)}`)
    .join('&');
  const channels = await helixGetData<HelixChannel>(
    `/channels?${channelQuery}`,
    accessToken,
  );
  for (const channel of channels.data) {
    const login = channel.broadcaster_login.toLowerCase();
    if (!login) {
      continue;
    }
    const title = channel.title.trim();
    const game = channel.game_name.trim();
    if (!title && !game) {
      continue;
    }
    setStreamEntry(login, title, game, at);
  }
}

async function fetchAndCacheTitleBatch(
  accessToken: string,
  batch: readonly string[],
): Promise<void> {
  if (batch.length === 0) {
    return;
  }
  const query = batch
    .map((login) => `user_login=${encodeURIComponent(login)}`)
    .join('&');
  const response = await helixGetData<HelixStream>(
    `/streams?${query}`,
    accessToken,
  );
  const now = Date.now();
  const found = new Set<string>();
  for (const stream of response.data) {
    const login = stream.user_login.toLowerCase();
    if (!login) {
      continue;
    }
    const title = stream.title.trim();
    const game = (stream.game_name ?? '').trim();
    if (!title && !game) {
      continue;
    }
    setStreamEntry(login, title, game, now);
    found.add(login);
  }
  const missing = batch.filter((login) => !found.has(login));
  if (missing.length > 0) {
    await fillMissingFromChannels(accessToken, missing, now);
  }
  for (const login of missing) {
    if (!titleCache.entries.has(login)) {
      titleCache.entries.delete(login);
    }
  }
}

async function refreshTitleCache(
  accessToken: string,
  logins: readonly string[],
): Promise<void> {
  const batches: string[][] = [];
  for (let offset = 0; offset < logins.length; offset += BATCH_SIZE) {
    batches.push(logins.slice(offset, offset + BATCH_SIZE));
  }
  await Promise.all(
    batches.map((batch) => fetchAndCacheTitleBatch(accessToken, batch)),
  );
  schedulePersistTitleCache();
}

/**
Map of lowercase login → Helix title + game. Missing / offline logins are
omitted. Empty map when not connected / Helix fails.

Per-login cache (15m) for live title/game only. Helix misses are not cached.
*/
export async function fetchTwitchStreamTitles(
  logins: readonly string[],
): Promise<Map<string, TwitchStreamHelixInfo>> {
  const unique = normalizeLogins(logins);
  if (unique.length === 0) {
    return new Map();
  }

  await hydrateTitleCacheFromGm();

  const accessToken = await getValidAccessToken();
  if (!accessToken) {
    return infoFromCache(unique);
  }

  try {
    const stale = loginsNeedingFetch(unique);
    if (stale.length > 0) {
      const key = stale.toSorted((a, b) => a.localeCompare(b)).join(',');
      if (
        titleCache.inFlight !== undefined &&
        titleCache.inFlightKey === key
      ) {
        await titleCache.inFlight;
      } else {
        const pending = refreshTitleCache(accessToken, stale);
        titleCache.inFlight = pending;
        titleCache.inFlightKey = key;
        try {
          await pending;
        } finally {
          if (titleCache.inFlight === pending) {
            titleCache.inFlight = undefined;
            titleCache.inFlightKey = '';
          }
        }
      }
    }
  } catch (error) {
    console.warn('[AWA Toolkit] Helix stream titles failed', error);
  }

  return infoFromCache(unique);
}

export function mergeStreamTitles<T extends { login: string; title: string }>(
  streams: readonly T[],
  titles: ReadonlyMap<string, TwitchStreamHelixInfo>,
): T[] {
  return streams.map((stream) => {
    const title = titles.get(stream.login)?.title;
    if (title === undefined || title === '' || title === stream.title) {
      return stream;
    }
    return { ...stream, title };
  });
}

/**
Refetch Helix titles for logins whose per-stream cache is older than
`minAgeMs` (default 5 minutes). Empty `logins` clears expired-only state.
*/
export async function refreshTwitchStreamTitlesIfOlderThan(
  logins: readonly string[],
  minAgeMs: number = TWITCH_MANUAL_REFRESH_MIN_AGE_MS,
): Promise<TwitchCacheRefreshResult> {
  const unique = normalizeLogins(logins);
  await hydrateTitleCacheFromGm();

  const accessToken = await getValidAccessToken();
  if (!accessToken) {
    return 'disconnected';
  }

  const now = Date.now();
  if (unique.length === 0) {
    let didClear = false;
    for (const [login, entry] of titleCache.entries) {
      if (now - entry.at < minAgeMs) {
        continue;
      }
      titleCache.entries.delete(login);
      didClear = true;
    }
    if (didClear) {
      schedulePersistTitleCache();
      return 'refreshed';
    }
    return 'fresh';
  }

  const stale = unique.filter((login) => {
    const entry = titleCache.entries.get(login);
    return !entry || now - entry.at >= minAgeMs;
  });
  if (stale.length === 0) {
    return 'fresh';
  }

  try {
    await refreshTitleCache(accessToken, stale);
    return 'refreshed';
  } catch (error) {
    console.warn('[AWA Toolkit] Helix stream titles refresh failed', error);
    return 'fresh';
  }
}

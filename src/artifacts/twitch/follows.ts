import { GM } from '$';

import { getValidTwitchSession } from './auth';
import {
  TWITCH_MANUAL_REFRESH_MIN_AGE_MS,
  type TwitchCacheRefreshResult,
} from './constants';
import { helixGetData } from './helix';

const FOLLOWS_CACHE_KEY = 'twitchFollowedLogins';
const FOLLOWS_TTL_MS = 20 * 60 * 1000;

interface HelixFollowedChannel {
  broadcaster_login: string;
}

interface FollowsCache {
  at: number;
  userId: string;
  logins: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFollowsCache(value: unknown): value is FollowsCache {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.at === 'number' &&
    typeof value.userId === 'string' &&
    Array.isArray(value.logins) &&
    value.logins.every((login) => typeof login === 'string')
  );
}

async function loadFollowsCache(): Promise<FollowsCache | undefined> {
  const raw = await GM.getValue(FOLLOWS_CACHE_KEY, '');
  if (typeof raw !== 'string' || raw.length === 0) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isFollowsCache(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function saveFollowsCache(cache: FollowsCache): Promise<void> {
  await GM.setValue(FOLLOWS_CACHE_KEY, JSON.stringify(cache));
}

export async function clearTwitchFollowsCache(): Promise<void> {
  await GM.setValue(FOLLOWS_CACHE_KEY, '');
}

async function fetchAllFollowedLogins(
  accessToken: string,
  userId: string,
): Promise<string[]> {
  const logins: string[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;

  for (;;) {
    const parameters = new URLSearchParams({
      user_id: userId,
      first: '100',
    });
    if (cursor) {
      parameters.set('after', cursor);
    }
    const response = await helixGetData<HelixFollowedChannel>(
      `/channels/followed?${parameters.toString()}`,
      accessToken,
    );
    for (const channel of response.data) {
      const login = channel.broadcaster_login.toLowerCase();
      if (!login || seen.has(login)) {
        continue;
      }
      seen.add(login);
      logins.push(login);
    }
    const next = response.pagination?.cursor;
    if (!next || response.data.length === 0) {
      break;
    }
    cursor = next;
  }

  return logins;
}

/**
Lowercase logins the connected user follows. Empty when disconnected.
Cached ~20 minutes per userId.
*/
export async function getFollowedTwitchLogins(): Promise<ReadonlySet<string>> {
  const session = await getValidTwitchSession();
  if (!session) {
    return new Set();
  }

  const cached = await loadFollowsCache();
  if (
    cached?.userId === session.userId &&
    Date.now() - cached.at < FOLLOWS_TTL_MS
  ) {
    return new Set(cached.logins);
  }

  try {
    const logins = await fetchAllFollowedLogins(
      session.accessToken,
      session.userId,
    );
    await saveFollowsCache({
      at: Date.now(),
      userId: session.userId,
      logins,
    });
    return new Set(logins);
  } catch (error) {
    console.warn('[AWA Toolkit] Helix followed channels failed', error);
    if (cached?.userId === session.userId) {
      return new Set(cached.logins);
    }
    return new Set();
  }
}

/**
Refetch follows when missing or older than `minAgeMs` (default 5 minutes).
*/
export async function refreshFollowedTwitchLoginsIfOlderThan(
  minAgeMs: number = TWITCH_MANUAL_REFRESH_MIN_AGE_MS,
): Promise<TwitchCacheRefreshResult> {
  const session = await getValidTwitchSession();
  if (!session) {
    return 'disconnected';
  }

  const cached = await loadFollowsCache();
  if (
    cached?.userId === session.userId &&
    Date.now() - cached.at < minAgeMs
  ) {
    return 'fresh';
  }

  try {
    const logins = await fetchAllFollowedLogins(
      session.accessToken,
      session.userId,
    );
    await saveFollowsCache({
      at: Date.now(),
      userId: session.userId,
      logins,
    });
    return 'refreshed';
  } catch (error) {
    console.warn('[AWA Toolkit] Helix followed channels refresh failed', error);
    return cached?.userId === session.userId ? 'fresh' : 'disconnected';
  }
}

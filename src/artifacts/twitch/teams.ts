import { GM } from '$';

import { getValidAccessToken } from './auth';
import { TWITCH_HIVE_TEAM, TWITCH_NEXUS_TEAM } from './constants';
import { helixGetData } from './helix';

const TEAMS_CACHE_KEY = 'awaTwitchTeamRosters';
const TEAMS_TTL_MS = 24 * 60 * 60 * 1000;

export interface AwaTwitchTeamRosters {
  fetchedAt: string;
  hive: string[];
  nexus: string[];
}

interface HelixTeamUser {
  user_login: string;
}

interface HelixTeam {
  team_name: string;
  users?: HelixTeamUser[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

function isAwaTwitchTeamRosters(value: unknown): value is AwaTwitchTeamRosters {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.fetchedAt === 'string' &&
    isStringArray(value.hive) &&
    isStringArray(value.nexus)
  );
}

async function loadTeamsCache(): Promise<AwaTwitchTeamRosters | undefined> {
  const raw = await GM.getValue(TEAMS_CACHE_KEY, '');
  if (typeof raw !== 'string' || raw.length === 0) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isAwaTwitchTeamRosters(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function saveTeamsCache(rosters: AwaTwitchTeamRosters): Promise<void> {
  await GM.setValue(TEAMS_CACHE_KEY, JSON.stringify(rosters));
}

function normalizeLogins(users: HelixTeamUser[] | undefined): string[] {
  const members = users ?? [];
  const logins: string[] = [];
  const seen = new Set<string>();
  for (const user of members) {
    const login = user.user_login.trim().toLowerCase();
    if (!login || seen.has(login)) {
      continue;
    }
    seen.add(login);
    logins.push(login);
  }
  return logins.toSorted((left, right) => left.localeCompare(right));
}

async function fetchTeamLogins(
  accessToken: string,
  teamName: string,
): Promise<string[]> {
  const response = await helixGetData<HelixTeam>(
    `/teams?name=${encodeURIComponent(teamName)}`,
    accessToken,
  );
  const team = response.data[0];
  return normalizeLogins(team?.users);
}

export async function refreshAwaTwitchTeamRosters(): Promise<
  AwaTwitchTeamRosters | undefined
> {
  const accessToken = await getValidAccessToken();
  if (!accessToken) {
    return undefined;
  }
  try {
    const [hive, nexus] = await Promise.all([
      fetchTeamLogins(accessToken, TWITCH_HIVE_TEAM),
      fetchTeamLogins(accessToken, TWITCH_NEXUS_TEAM),
    ]);
    const rosters: AwaTwitchTeamRosters = {
      fetchedAt: new Date().toISOString(),
      hive,
      nexus,
    };
    await saveTeamsCache(rosters);
    return rosters;
  } catch (error) {
    console.warn('[AWA Toolkit] Helix team rosters failed', error);
    return undefined;
  }
}

function isFresh(rosters: AwaTwitchTeamRosters): boolean {
  const fetchedAt = Date.parse(rosters.fetchedAt);
  return Number.isFinite(fetchedAt) && Date.now() - fetchedAt < TEAMS_TTL_MS;
}

/**
Hive + Nexus Twitch team member logins for achievement helper (and callers).
Refreshes when missing/stale and Twitch is connected.
*/
export async function getAwaTwitchTeamRosters(): Promise<
  AwaTwitchTeamRosters | undefined
> {
  const cached = await loadTeamsCache();
  if (cached && isFresh(cached)) {
    return cached;
  }
  const refreshed = await refreshAwaTwitchTeamRosters();
  return refreshed ?? cached;
}

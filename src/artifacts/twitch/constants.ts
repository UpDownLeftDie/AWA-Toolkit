/**
Public Twitch app Client-ID for AWA Toolkit (Device Code / Helix). Safe to
embed — not a secret. Rate limits are shared across installs of this script.
*/
export const TWITCH_CLIENT_ID = 'szzptip0rj2y93u9c4dxw51o5zqi12';

export const TWITCH_SCOPES = ['user:read:follows'] as const;

export const TWITCH_ID_BASE = 'https://id.twitch.tv';
export const TWITCH_API_BASE = 'https://api.twitch.tv/helix';

export const TWITCH_HIVE_TEAM = 'alienwarehive';
export const TWITCH_NEXUS_TEAM = 'alienwarenexus';

export const TWITCH_FETCH_TIMEOUT_MS = 12_000;

/**
Manual ↻ refresh only hits Helix when cache is at least this old.
*/
export const TWITCH_MANUAL_REFRESH_MIN_AGE_MS = 5 * 60 * 1000;

/**
Minimum time between ↻ button presses.
*/
export const TWITCH_MANUAL_REFRESH_COOLDOWN_MS = 60 * 1000;

export type TwitchCacheRefreshResult = 'refreshed' | 'fresh' | 'disconnected';

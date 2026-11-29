import { GM } from '$';

import { TWITCH_CLIENT_ID, TWITCH_SCOPES } from './constants';
import {
  HelixHttpError,
  helixGetData,
  twitchIdPost,
} from './helix';

const AUTH_KEY = 'twitchHelixAuth';
const REFRESH_SKEW_MS = 60_000;

export interface TwitchAuthSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  userId: string;
  login: string;
}

interface DeviceCodeResponse {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface HelixUser {
  id: string;
  login: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isTwitchAuthSession(value: unknown): value is TwitchAuthSession {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.accessToken === 'string' &&
    typeof value.refreshToken === 'string' &&
    typeof value.expiresAt === 'number' &&
    typeof value.userId === 'string' &&
    typeof value.login === 'string'
  );
}

function parseTokenResponse(json: unknown): TokenResponse | undefined {
  if (!isRecord(json)) {
    return undefined;
  }
  const accessToken = json.access_token;
  const refreshToken = json.refresh_token;
  const expiresIn = json.expires_in;
  if (
    typeof accessToken !== 'string' ||
    typeof refreshToken !== 'string' ||
    typeof expiresIn !== 'number'
  ) {
    return undefined;
  }
  return { accessToken, refreshToken, expiresIn };
}

function scopesParameter(): string {
  return TWITCH_SCOPES.join(' ');
}

export async function loadTwitchAuthSession(): Promise<
  TwitchAuthSession | undefined
> {
  const raw = await GM.getValue(AUTH_KEY, '');
  if (typeof raw !== 'string' || raw.length === 0) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return isTwitchAuthSession(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

async function saveTwitchAuthSession(session: TwitchAuthSession): Promise<void> {
  await GM.setValue(AUTH_KEY, JSON.stringify(session));
}

export async function clearTwitchAuthSession(): Promise<void> {
  await GM.setValue(AUTH_KEY, '');
}

export async function getTwitchAuthStatus(): Promise<
  { connected: true; login: string } | { connected: false }
> {
  const session = await loadTwitchAuthSession();
  if (!session) {
    return { connected: false };
  }
  return { connected: true, login: session.login };
}

async function fetchHelixUser(accessToken: string): Promise<HelixUser> {
  const response = await helixGetData<HelixUser>('/users', accessToken);
  const user = response.data[0];
  if (!user?.id || !user.login) {
    throw new Error('Twitch /users returned no profile');
  }
  return { id: user.id, login: user.login.toLowerCase() };
}

async function persistTokenResponse(
  token: TokenResponse,
): Promise<TwitchAuthSession> {
  const user = await fetchHelixUser(token.accessToken);
  const session: TwitchAuthSession = {
    accessToken: token.accessToken,
    refreshToken: token.refreshToken,
    expiresAt: Date.now() + token.expiresIn * 1000,
    userId: user.id,
    login: user.login,
  };
  await saveTwitchAuthSession(session);
  return session;
}

async function refreshAccessToken(
  refreshToken: string,
): Promise<TwitchAuthSession> {
  const response = await twitchIdPost('/oauth2/token', {
    client_id: TWITCH_CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  const token = parseTokenResponse(response.json);
  if (!token || response.status < 200 || response.status >= 300) {
    await clearTwitchAuthSession();
    throw new HelixHttpError(
      'Twitch token refresh failed',
      response.status,
      response.responseText,
    );
  }
  return persistTokenResponse(token);
}

/**
Returns a valid access token, refreshing when near expiry. Clears storage on
unrecoverable auth failure.
*/
export async function getValidAccessToken(): Promise<string | undefined> {
  const session = await loadTwitchAuthSession();
  if (!session) {
    return undefined;
  }
  if (session.expiresAt - REFRESH_SKEW_MS > Date.now()) {
    return session.accessToken;
  }
  try {
    const refreshed = await refreshAccessToken(session.refreshToken);
    return refreshed.accessToken;
  } catch (error) {
    console.warn('[AWA Toolkit] Twitch token refresh failed', error);
    return undefined;
  }
}

export async function getValidTwitchSession(): Promise<
  TwitchAuthSession | undefined
> {
  const token = await getValidAccessToken();
  if (!token) {
    return undefined;
  }
  return loadTwitchAuthSession();
}

export async function startTwitchDeviceCode(): Promise<DeviceCodeResponse> {
  const response = await twitchIdPost('/oauth2/device', {
    client_id: TWITCH_CLIENT_ID,
    scopes: scopesParameter(),
  });
  if (!isRecord(response.json)) {
    throw new HelixHttpError(
      'Device code start failed',
      response.status,
      response.responseText,
    );
  }
  const deviceCode = response.json.device_code;
  const userCode = response.json.user_code;
  const verificationUri = response.json.verification_uri;
  const expiresIn = response.json.expires_in;
  if (
    typeof deviceCode !== 'string' ||
    typeof userCode !== 'string' ||
    typeof verificationUri !== 'string' ||
    typeof expiresIn !== 'number'
  ) {
    throw new HelixHttpError(
      'Device code payload incomplete',
      response.status,
      response.responseText,
    );
  }
  const interval = response.json.interval;
  return {
    deviceCode,
    userCode,
    verificationUri,
    expiresIn,
    interval: typeof interval === 'number' && interval > 0 ? interval : 5,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function devicePollMessage(json: unknown): string | undefined {
  if (!isRecord(json)) {
    return undefined;
  }
  return typeof json.message === 'string' ? json.message : undefined;
}

/**
Poll until the user completes Device Code auth, then persist the session.
*/
export async function pollTwitchDeviceToken(
  device: DeviceCodeResponse,
  options: { signal?: AbortSignal } = {},
): Promise<TwitchAuthSession> {
  const deadline = Date.now() + device.expiresIn * 1000;
  let intervalMs = Math.max(device.interval, 1) * 1000;

  while (Date.now() < deadline) {
    if (options.signal?.aborted) {
      throw new Error('Twitch connect cancelled');
    }
    await sleep(intervalMs);
    if (options.signal?.aborted) {
      throw new Error('Twitch connect cancelled');
    }

    const response = await twitchIdPost('/oauth2/token', {
      client_id: TWITCH_CLIENT_ID,
      scopes: scopesParameter(),
      device_code: device.deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    const token = parseTokenResponse(response.json);
    if (token) {
      return persistTokenResponse(token);
    }

    const message = devicePollMessage(response.json)?.toLowerCase() ?? '';
    if (message.includes('authorization_pending')) {
      continue;
    }
    if (message.includes('slow_down')) {
      intervalMs += 1000;
      continue;
    }
    if (
      message.includes('expired') ||
      message.includes('access_denied') ||
      message.includes('invalid')
    ) {
      throw new HelixHttpError(
        message || 'Twitch device auth failed',
        response.status,
        response.responseText,
      );
    }
  }

  throw new Error('Twitch connect timed out');
}

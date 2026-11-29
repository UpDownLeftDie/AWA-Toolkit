import { GM_xmlhttpRequest } from '$';

import {
  TWITCH_API_BASE,
  TWITCH_CLIENT_ID,
  TWITCH_FETCH_TIMEOUT_MS,
  TWITCH_ID_BASE,
} from './constants';

export interface HelixResponse<T> {
  data: T[];
  pagination?: { cursor?: string };
}

export class HelixHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(message);
    this.name = 'HelixHttpError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function gmRequest(options: {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  data?: string;
}): Promise<{ status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    GM_xmlhttpRequest({
      method: options.method,
      url: options.url,
      ...(options.headers && { headers: options.headers }),
      ...((options.data !== undefined) && { data: options.data }),
      timeout: TWITCH_FETCH_TIMEOUT_MS,
      onload: (response) => {
        resolve({
          status: response.status,
          responseText: response.responseText,
        });
      },
      onerror: () => {
        reject(new Error(`Network error for ${options.url}`));
      },
      ontimeout: () => {
        reject(new Error(`Timeout for ${options.url}`));
      },
    });
  });
}

export async function gmRequestJson(
  options: {
    method: 'GET' | 'POST';
    url: string;
    headers?: Record<string, string>;
    data?: string;
  },
): Promise<{ status: number; json: unknown; responseText: string }> {
  const response = await gmRequest(options);
  let json: unknown;
  try {
    json = response.responseText ? JSON.parse(response.responseText) : undefined;
  } catch {
    json = undefined;
  }
  return { status: response.status, json, responseText: response.responseText };
}

export function formBody(fields: Record<string, string>): string {
  return Object.entries(fields)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    )
    .join('&');
}

export async function twitchIdPost(
  path: string,
  fields: Record<string, string>,
): Promise<{ status: number; json: unknown; responseText: string }> {
  return gmRequestJson({
    method: 'POST',
    url: `${TWITCH_ID_BASE}${path}`,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    data: formBody(fields),
  });
}

export async function helixGet(
  pathWithQuery: string,
  accessToken: string,
): Promise<{ status: number; json: unknown; responseText: string }> {
  return gmRequestJson({
    method: 'GET',
    url: `${TWITCH_API_BASE}${pathWithQuery}`,
    headers: {
      'Client-Id': TWITCH_CLIENT_ID,
      Authorization: `Bearer ${accessToken}`,
    },
  });
}

export async function helixGetData<T>(
  pathWithQuery: string,
  accessToken: string,
): Promise<HelixResponse<T>> {
  const response = await helixGet(pathWithQuery, accessToken);
  if (response.status === 401) {
    throw new HelixHttpError('Unauthorized', response.status, response.responseText);
  }
  if (response.status < 200 || response.status >= 300) {
    throw new HelixHttpError(
      `Helix ${response.status}`,
      response.status,
      response.responseText,
    );
  }
  if (!isRecord(response.json) || !Array.isArray(response.json.data)) {
    throw new HelixHttpError(
      'Unexpected Helix payload',
      response.status,
      response.responseText,
    );
  }
  const pagination = isRecord(response.json.pagination)
    ? response.json.pagination
    : undefined;
  const cursor =
    pagination && typeof pagination.cursor === 'string'
      ? pagination.cursor
      : undefined;
  return {
    data: response.json.data as T[],
    ...(cursor !== undefined && { pagination: { cursor } }),
  };
}

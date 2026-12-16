import { RELAY_PATH } from './data';

export const RELAY_CREATE_PATH = '/relay/posts/create';
export const RELAY_FALLBACK_TAG = '7';
export const RELAY_POST_CONTENT = 'Relay post';
/**
Seconds-scale pause between create / delete-token / delete / next create.
*/
export const RELAY_STEP_DELAY_MS = 7000;
/**
AWA rejects back-to-back creates (~60s). Wait at least this long between
successful creates or the next POST returns my-feed with no post id.
*/
export const RELAY_CREATE_COOLDOWN_MS = 65_000;

export class RelayCreateRateLimitedError extends Error {
  constructor(
    message = 'relay create rate-limited (response was my-feed, no post id)',
  ) {
    super(message);
    this.name = 'RelayCreateRateLimitedError';
  }
}

/**
Body text for the Nth credited relay post (1-based).
*/
export function relayPostContentForNumber(postNumber: number): string {
  return `${RELAY_POST_CONTENT} #${String(postNumber)}`;
}

const RELAY_POST_UUID =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export interface RelayCreateForm {
  action: string;
  token: string;
  tag: string;
}

export function relayDeleteTokenPath(postId: string): string {
  return `/relay/posts/delete-token/${postId}?_=${String(Date.now())}`;
}

export function relayDeletePath(postId: string): string {
  return `/relay/posts/delete/${postId}`;
}

export function relayPostPath(postId: string): string {
  return `/relay/${postId}`;
}

export function parseRelayPostIdFromUrl(url: string): string | undefined {
  const match =
    /\/relay\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(
      url,
    );
  return match?.[1];
}

export function parseRelayPostIdFromHtml(html: string): string | undefined {
  const fromPath = parseRelayPostIdFromUrl(html);
  if (fromPath) {
    return fromPath;
  }
  const match = RELAY_POST_UUID.exec(html);
  return match?.[0];
}

/**
Scrape composer fields from Relay my-feed (or any page that embeds the create form).
*/
export function scrapeRelayCreateForm(
  document_: Document,
): RelayCreateForm | undefined {
  const form =
    document_.querySelector<HTMLFormElement>(
      `form[action*="/relay/posts/create"]`,
    ) ??
    document_.querySelector<HTMLFormElement>(
      'form[action$="/relay/posts/create"]',
    );
  if (!form) {
    return undefined;
  }
  const tokenInput = form.querySelector<HTMLInputElement>(
    'input[name="post[_token]"]',
  );
  const token = tokenInput?.value.trim();
  if (!token) {
    return undefined;
  }
  const tagInput = form.querySelector<HTMLInputElement | HTMLSelectElement>(
    '[name="post[tag]"]',
  );
  const tagValue = tagInput?.value.trim();
  const tag = tagValue && tagValue.length > 0 ? tagValue : RELAY_FALLBACK_TAG;
  const actionAttribute = form.getAttribute('action')?.trim();
  const action =
    actionAttribute && actionAttribute.length > 0
      ? actionAttribute
      : RELAY_CREATE_PATH;
  return { action, token, tag };
}

export function buildRelayCreateFormData(
  form: RelayCreateForm,
  content: string,
): FormData {
  const body = new FormData();
  body.set('post[content]', content);
  body.set('post[announcementTitle]', '');
  body.set('post[embedUrl]', '');
  // Empty file part is required — omitting it makes AWA reject the post.
  body.set('post[images][0][image][fileObject]', new File([], ''));
  body.set('post[images][0][imageAlt]', '');
  body.set('post[tag]', form.tag);
  body.set('post[_token]', form.token);
  return body;
}

function tokenFromRecord(record: Record<string, unknown>): string | undefined {
  for (const key of ['_token', 'token', 'csrf', 'csrfToken', 'csrf_token']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

function tokenFromHtmlOrBare(trimmed: string): string | undefined {
  const inputMatch =
    /name=["']_token["'][^>]*value=["']([^"']+)["']/i.exec(trimmed) ??
    /value=["']([^"']+)["'][^>]*name=["']_token["']/i.exec(trimmed);
  if (inputMatch?.[1]) {
    return inputMatch[1];
  }
  if (!trimmed.includes('<') && trimmed.length > 8) {
    return trimmed;
  }
  return undefined;
}

function tokenFromParsedJson(parsed: unknown): string | undefined {
  if (typeof parsed !== 'object' || !parsed) {
    return undefined;
  }
  const record = parsed as Record<string, unknown>;
  const direct = tokenFromRecord(record);
  if (direct) {
    return direct;
  }
  if (typeof record.data === 'object' && record.data) {
    return tokenFromRecord(record.data as Record<string, unknown>);
  }
  return undefined;
}

function tokenFromStringPayload(payload: string): string | undefined {
  const trimmed = payload.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const fromJson = tokenFromParsedJson(JSON.parse(trimmed) as unknown);
      if (fromJson) {
        return fromJson;
      }
    } catch {
      // Fall through to HTML / bare token.
    }
  }
  return tokenFromHtmlOrBare(trimmed);
}

export function parseDeleteToken(payload: unknown): string | undefined {
  if (typeof payload === 'string') {
    return tokenFromStringPayload(payload);
  }
  return tokenFromParsedJson(payload);
}

/**
True when the post page / feed markup still references this post id.
*/
export function doesRelayPostExistInDocument(
  document_: Document,
  postId: string,
): boolean {
  const needle = postId.toLowerCase();
  for (const node of document_.querySelectorAll(
    '[data-post-id], a[href*="/relay/"]',
  )) {
    // getAttribute keeps unit tests (no HTMLElement/dataset) working.
    // eslint-disable-next-line unicorn/dom-node-dataset -- testable without DOM HTMLElement
    const dataId = node.getAttribute('data-post-id')?.trim().toLowerCase();
    if (dataId === needle) {
      return true;
    }
    const href = node.getAttribute('href')?.toLowerCase() ?? '';
    if (href.includes(`/relay/${needle}`)) {
      return true;
    }
  }
  return false;
}

export async function fetchRelayCreateForm(
  fetchImpl: typeof fetch = fetch,
): Promise<RelayCreateForm | undefined> {
  const response = await fetchImpl(RELAY_PATH, {
    headers: { Accept: 'text/html' },
  });
  if (!response.ok) {
    console.warn(
      '[Achievements] relay create form fetch failed',
      response.status,
    );
    return undefined;
  }
  const document_ = new DOMParser().parseFromString(
    await response.text(),
    'text/html',
  );
  return scrapeRelayCreateForm(document_);
}

/**
Resolve the new post id from a create response. Prefer the final/Location URL
over scraping arbitrary UUIDs out of feed HTML (that can pick the wrong post).
*/
export function parseRelayPostIdFromCreateResponse(options: {
  url: string;
  html: string;
  locationHeader?: string;
}): string | undefined {
  const fromLocation =
    options.locationHeader === undefined
      ? undefined
      : parseRelayPostIdFromUrl(options.locationHeader);
  if (fromLocation) {
    return fromLocation;
  }
  const fromUrl = parseRelayPostIdFromUrl(options.url);
  if (fromUrl) {
    return fromUrl;
  }
  // Only accept HTML ids when the response URL is clearly a post page.
  if (/\/relay\/[0-9a-f-]{36}/i.test(options.url)) {
    return parseRelayPostIdFromHtml(options.html);
  }
  return undefined;
}

export async function createRelayPost(
  form: RelayCreateForm,
  content: string = RELAY_POST_CONTENT,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  // Follow redirects — `redirect: 'manual'` becomes an opaque redirect in the
  // browser (status 0, no Location), while AWA has already created the post.
  // That left orphans: create succeeded server-side, we never got an id to delete.
  const response = await fetchImpl(form.action, {
    method: 'POST',
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    body: buildRelayCreateFormData(form, content),
  });
  const html = await response.text();
  const locationHeader = response.headers.get('Location') ?? undefined;
  const postId = parseRelayPostIdFromCreateResponse({
    url: response.url,
    html,
    ...(locationHeader !== undefined && { locationHeader }),
  });
  if (!postId) {
    // Successful creates redirect to /relay/{uuid}. Rate-limited / rejected
    // creates bounce back to my-feed with no new post id.
    if (/\/relay\/my-feed/i.test(response.url)) {
      throw new RelayCreateRateLimitedError(
        `createRelayPost rate-limited (status ${String(response.status)}, url ${response.url})`,
      );
    }
    throw new Error(
      `createRelayPost: missing post id (status ${String(response.status)}, url ${response.url})`,
    );
  }
  console.log('[Achievements] relay created', { postId });
  return postId;
}

export async function fetchRelayDeleteToken(
  postId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const response = await fetchImpl(relayDeleteTokenPath(postId), {
    method: 'GET',
    headers: {
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      `delete-token failed: ${String(response.status)} ${text.slice(0, 120)}`,
    );
  }
  const token = parseDeleteToken(text);
  if (!token) {
    throw new Error(
      `delete-token: could not parse _token (${text.slice(0, 160)})`,
    );
  }
  console.log('[Achievements] relay delete-token ok', { postId });
  return token;
}

export async function deleteRelayPost(
  postId: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const body = new URLSearchParams({ _token: token });
  const response = await fetchImpl(relayDeletePath(postId), {
    method: 'POST',
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body,
    redirect: 'manual',
  });
  if (
    response.ok ||
    response.status === 0 ||
    (response.status >= 300 && response.status < 400)
  ) {
    console.log('[Achievements] relay delete posted', {
      postId,
      status: response.status,
    });
    return;
  }
  let detail = '';
  try {
    const bodyText = await response.text();
    detail = bodyText.slice(0, 120);
  } catch {
    // Keep empty detail when the error body cannot be read.
  }
  throw new Error(`delete failed: ${String(response.status)} ${detail}`);
}

/**
True when HTML still references the post id (data-post-id or /relay/{id}).
*/
export function doesRelayPostExistInHtml(
  html: string,
  postId: string,
): boolean {
  const needle = postId.toLowerCase();
  const haystack = html.toLowerCase();
  if (haystack.includes(`data-post-id="${needle}"`)) {
    return true;
  }
  if (haystack.includes(`data-post-id='${needle}'`)) {
    return true;
  }
  return haystack.includes(`/relay/${needle}`);
}

/**
Returns true when the post is still present (delete stuck).
*/
export async function doesRelayPostStillExist(
  postId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const response = await fetchImpl(relayPostPath(postId), {
    headers: { Accept: 'text/html' },
  });
  if (response.status === 404) {
    return false;
  }
  if (!response.ok) {
    // Ambiguous network/server error — treat as still present so we abort safely.
    return true;
  }
  if (!response.url.toLowerCase().includes(postId.toLowerCase())) {
    return false;
  }
  const html = await response.text();
  return doesRelayPostExistInHtml(html, postId);
}

/**
Delete-token → delete → verify gone. Returns whether the post is confirmed gone.

Pass `shouldForceDelete: true` right after create — a brand-new post can 404
briefly (or resolve to a feed URL), and treating that as "already gone" skips
the delete APIs entirely.
*/
export async function deleteRelayPostAndVerify(
  postId: string,
  options: {
    fetchImpl?: typeof fetch;
    delayMs?: number;
    delay?: (ms: number) => Promise<void>;
    shouldForceDelete?: boolean;
  } = {},
): Promise<{ isGone: boolean }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const shouldForceDelete = options.shouldForceDelete === true;

  if (
    !shouldForceDelete &&
    !(await doesRelayPostStillExist(postId, fetchImpl))
  ) {
    console.log('[Achievements] relay already gone before delete', { postId });
    return { isGone: true };
  }

  const delayMs = options.delayMs ?? RELAY_STEP_DELAY_MS;
  const delay =
    options.delay ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  const token = await fetchRelayDeleteToken(postId, fetchImpl);
  await delay(delayMs);
  await deleteRelayPost(postId, token, fetchImpl);
  await delay(delayMs);
  const doesStillExist = await doesRelayPostStillExist(postId, fetchImpl);
  console.log('[Achievements] relay delete verify', {
    postId,
    isGone: !doesStillExist,
  });
  return { isGone: !doesStillExist };
}

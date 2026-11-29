import { RELAY_FALLBACK_TAG } from './relayMutate';
import { appendVisitedPaths } from './visitBatch';

export const RELAY_REACT_CREATE_PATH = '/relay/reactions/create';
export const RELAY_REACT_EMOJI = 'thumbs up';
export const RELAY_REACT_TAG = RELAY_FALLBACK_TAG; // Greetings
/**
Gentle pace between thumbs-up POSTs (no known hard cooldown like create).
*/
export const RELAY_REACT_DELAY_MS = 1750;
/**
Backoff when the reaction endpoint rate-limits.
*/
export const RELAY_REACT_RATE_LIMIT_BACKOFF_MS = 15_000;
/**
Max feed pages to walk in one background session (~25 posts each).
*/
export const RELAY_REACT_SESSION_PAGE_LIMIT = 8;
/**
Cap stored attempted numeric post ids.
*/
export const RELAY_REACTED_ID_HISTORY_CAP = 400;

export const RELAY_REACT_GROUP = 'relay-react';

export const RELAY_REACT_THRESHOLDS: readonly {
  id: string;
  title: string;
  count: number;
}[] = [
  { id: 'react-to-a-relay', title: 'React to a relay', count: 1 },
  { id: 'react-to-10-relays', title: 'React to 10 relays', count: 10 },
  { id: 'react-to-50-relays', title: 'React to 50 relays', count: 50 },
  { id: 'react-to-100-relays', title: 'React to 100 relays', count: 100 },
];

export function highestRelayReactThreshold(): number {
  let max = 0;
  for (const row of RELAY_REACT_THRESHOLDS) {
    max = Math.max(max, row.count);
  }
  return max;
}

export function relayReactTargetForId(id: string): number | undefined {
  return RELAY_REACT_THRESHOLDS.find((row) => row.id === id)?.count;
}

/**
`/relay/my-feed?tag=7` for page 1; `/relay/my-feed/all/{n}?tag=7` after that
(matches AWA's Next pagination button).
*/
export function relayReactFeedPath(page: number): string {
  const safePage = Number.isFinite(page) && page > 1 ? Math.floor(page) : 1;
  const base =
    safePage <= 1
      ? '/relay/my-feed'
      : `/relay/my-feed/all/${String(safePage)}`;
  return `${base}?tag=${RELAY_REACT_TAG}`;
}

function parseNumericPostId(raw: string | null | undefined): number | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
Numeric content ids for `/relay/reactions/create` — from the emoji picker
button (`#pick-emoji`), not the card UUID on `.relay__post-card`.
*/
export function scrapeRelayFeedReactionPostIds(document_: Document): number[] {
  const ids: number[] = [];
  const seen = new Set<number>();
  for (const button of document_.querySelectorAll(
    'button#pick-emoji[data-post-id], .emoji-picker-container[data-post-id]',
  )) {
    // getAttribute keeps unit tests (no HTMLElement/dataset) working.
    // eslint-disable-next-line unicorn/dom-node-dataset -- testable without DOM HTMLElement
    const parsed = parseNumericPostId(button.getAttribute('data-post-id'));
    if (parsed === undefined || seen.has(parsed)) {
      continue;
    }
    seen.add(parsed);
    ids.push(parsed);
  }
  if (ids.length > 0) {
    return ids;
  }
  // Fallback: report link data-content-id on RelayPost rows.
  for (const link of document_.querySelectorAll(
    'a[data-content-type="RelayPost"][data-content-id]',
  )) {
    // eslint-disable-next-line unicorn/dom-node-dataset -- testable without DOM HTMLElement
    const parsed = parseNumericPostId(link.getAttribute('data-content-id'));
    if (parsed === undefined || seen.has(parsed)) {
      continue;
    }
    seen.add(parsed);
    ids.push(parsed);
  }
  return ids;
}

export function appendReactedPostIds(
  existing: readonly string[] | undefined,
  added: readonly number[],
  cap = RELAY_REACTED_ID_HISTORY_CAP,
): string[] {
  return appendVisitedPaths(existing, added.map(String), cap);
}

export function buildRelayReactionBody(postId: number): string {
  return JSON.stringify({
    postId,
    emoji: RELAY_REACT_EMOJI,
    isLink: 1,
    custom: true,
  });
}

export type RelayReactOutcome = 'ok' | 'skip' | 'rateLimited' | 'error';

/**
POST thumbs-up. Soft failures (already reacted / 4xx) → skip; 429 → rateLimited.
*/
export async function createRelayReaction(
  postId: number,
  fetchImpl: typeof fetch = fetch,
): Promise<RelayReactOutcome> {
  const response = await fetchImpl(RELAY_REACT_CREATE_PATH, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: '*/*',
      'Content-Type': 'json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: buildRelayReactionBody(postId),
  });
  if (response.status === 429) {
    return 'rateLimited';
  }
  if (response.ok) {
    console.log('[Achievements] relay reaction ok', { postId });
    return 'ok';
  }
  // Already reacted / invalid / auth soft-fail — advance without aborting.
  if (response.status >= 400 && response.status < 500) {
    console.log('[Achievements] relay reaction skip', {
      postId,
      status: response.status,
    });
    return 'skip';
  }
  console.warn('[Achievements] relay reaction error', {
    postId,
    status: response.status,
  });
  return 'error';
}

export function delayRelayReactStep(
  ms = RELAY_REACT_DELAY_MS,
): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

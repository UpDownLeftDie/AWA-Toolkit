import { NEWS_PATH, VIDEOS_PATH } from './data';

export const VISIT_BATCH_ITEM_LIMIT = 30;
export const VISIT_BATCH_BUDGET_MS = 45_000;
export const VISIT_PATH_HISTORY_CAP = 1200;
/**
Max ESI listing pages to walk in one batch while filling the item limit.
*/
export const VISIT_ESI_PAGE_WALK_LIMIT = 5;
/**
Safety cap on consecutive batches in one background session (~30 URLs each).
*/
export const VISIT_BATCH_SESSION_LIMIT = 50;

export type VisitBatchKind = 'watch' | 'read';

/**
Append newly visited paths, dropping oldest when over the FIFO cap.
*/
export function appendVisitedPaths(
  existing: readonly string[] | undefined,
  added: readonly string[],
  cap = VISIT_PATH_HISTORY_CAP,
): string[] {
  const seen = new Set<string>();
  const next: string[] = [];
  const combined = [...(existing ?? []), ...added];
  for (const path of combined) {
    if (!path || seen.has(path)) {
      continue;
    }
    seen.add(path);
    next.push(path);
  }
  if (next.length <= cap) {
    return next;
  }
  return next.slice(next.length - cap);
}

export function listingPathForKind(
  kind: VisitBatchKind,
  page: number,
): string {
  const base = kind === 'watch' ? VIDEOS_PATH : NEWS_PATH;
  const safePage = Number.isFinite(page) && page > 1 ? Math.floor(page) : 1;
  return safePage <= 1 ? base : `${base}?page=${String(safePage)}`;
}

/**
AWA loads Video/News grids via ESI JSON, not SSR HTML.
`/esi/featured-tile-data/Video` and `/esi/featured-tile-data/Video/2`.
*/
export function esiListingPathForKind(
  kind: VisitBatchKind,
  page: number,
): string {
  const contentType = kind === 'watch' ? 'Video' : 'News';
  const base = `/esi/featured-tile-data/${contentType}`;
  const safePage = Number.isFinite(page) && page > 1 ? Math.floor(page) : 1;
  return safePage <= 1 ? base : `${base}/${String(safePage)}`;
}

function normalizeContentPath(raw: string): string | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    return new URL(raw, 'https://www.alienwarearena.com').pathname || undefined;
  } catch {
    return raw.startsWith('/') ? raw.split('?', 1)[0] : undefined;
  }
}

/**
Extract content paths from ESI featured-tile-data JSON.
*/
export function itemPathsFromEsiPayload(
  payload: unknown,
  visited: ReadonlySet<string>,
  limit: number,
): { paths: string[]; pageItemCount: number } {
  if (!payload || typeof payload !== 'object') {
    return { paths: [], pageItemCount: 0 };
  }
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data)) {
    return { paths: [], pageItemCount: 0 };
  }
  const paths: string[] = [];
  const seen = new Set<string>();
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    const record = entry as { url?: unknown };
    if (typeof record.url !== 'string') {
      continue;
    }
    const path = normalizeContentPath(record.url);
    if (!path || seen.has(path) || visited.has(path)) {
      continue;
    }
    seen.add(path);
    paths.push(path);
    if (paths.length >= limit) {
      break;
    }
  }
  return { paths, pageItemCount: data.length };
}

function isListingPath(path: string, kind: VisitBatchKind): boolean {
  if (kind === 'watch') {
    return path === VIDEOS_PATH || path === '/ucf/Video';
  }
  return path === NEWS_PATH || path === '/ucf/News';
}

function itemLinkSelectorList(kind: VisitBatchKind): string {
  const hrefs =
    kind === 'watch'
      ? ['/ucf/show/', '/ucf/Video', '/video/']
      : ['/ucf/show/', '/ucf/News', '/blogs/'];
  return hrefs
    .map((href) => `:scope a[href*="${href}"]`)
    .join(', ');
}

function shouldSkipItemPath(
  path: string,
  kind: VisitBatchKind,
  seen: ReadonlySet<string>,
  visited: ReadonlySet<string>,
): boolean {
  return (
    !path ||
    isListingPath(path, kind) ||
    seen.has(path) ||
    visited.has(path)
  );
}

/**
HTML fallback when ESI is unavailable.
*/
export function itemPathsFromListing(
  document_: Document,
  kind: VisitBatchKind,
  visited: ReadonlySet<string>,
  limit: number,
): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  const root = document_.documentElement;
  const links = [
    ...root.querySelectorAll<HTMLAnchorElement>(itemLinkSelectorList(kind)),
  ];
  for (const link of links) {
    const path = link.pathname;
    if (shouldSkipItemPath(path, kind, seen, visited)) {
      continue;
    }
    seen.add(path);
    paths.push(path);
    if (paths.length >= limit) {
      break;
    }
  }
  return paths;
}

function pageNumberFromSearch(search: string): number | undefined {
  const match = /[?&]page=(\d+)/i.exec(search);
  if (!match) {
    return undefined;
  }
  const page = Number(match[1]);
  return Number.isFinite(page) ? page : undefined;
}

function parseListingLink(
  link: HTMLAnchorElement,
): { pathname: string; search: string } | undefined {
  try {
    const url = new URL(link.href, 'https://example.invalid');
    return { pathname: url.pathname, search: url.search };
  } catch {
    return undefined;
  }
}

function higherPageFromLink(
  link: HTMLAnchorElement,
  kind: VisitBatchKind,
  currentPage: number,
): number | undefined {
  if (link.rel === 'prev') {
    return undefined;
  }
  const parsed = parseListingLink(link);
  if (!parsed || !isListingPath(parsed.pathname, kind)) {
    return undefined;
  }
  const page = pageNumberFromSearch(parsed.search);
  if (page === undefined) {
    return link.rel === 'next' && currentPage >= 1
      ? currentPage + 1
      : undefined;
  }
  return page > currentPage ? page : undefined;
}

/**
Detect the next listing page number from pagination links on the current page.
Returns undefined when no higher page is found.
*/
export function nextListingPageFromDocument(
  document_: Document,
  kind: VisitBatchKind,
  currentPage: number,
): number | undefined {
  const root = document_.documentElement;
  const candidates = [
    ...root.querySelectorAll<HTMLAnchorElement>(
      ':scope a[rel="next"], :scope .pagination a[href], :scope nav a[href*="page="], :scope a[href*="?page="], :scope a[href*="&page="]',
    ),
  ];
  let best: number | undefined;
  for (const link of candidates) {
    const page = higherPageFromLink(link, kind, currentPage);
    if (page === undefined) {
      continue;
    }
    if (link.rel === 'next' && pageNumberFromSearch(
      parseListingLink(link)?.search ?? '',
    ) === undefined) {
      return page;
    }
    if (best === undefined || page < best) {
      best = page;
    }
  }
  return best;
}

/**
Pick up to `limit` unvisited item paths from the current listing page document.
*/
export function selectBatchPaths(
  document_: Document,
  kind: VisitBatchKind,
  visitedPaths: readonly string[] | undefined,
  limit: number,
): string[] {
  const visited = new Set(visitedPaths);
  return itemPathsFromListing(document_, kind, visited, limit);
}

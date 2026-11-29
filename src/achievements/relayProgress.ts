import { ACHIEVEMENTS } from './data';
import type { AchievementProgress, AchievementSnapshot } from './scraper';

/**
Relay post achievement thresholds (group `relay-post`).
Count unique `.relay__post-card` nodes on `/relay/posts/user/{id}`.
*/
export const RELAY_POST_GROUP = 'relay-post';

export const RELAY_POST_THRESHOLDS: readonly {
  id: string;
  title: string;
  count: number;
}[] = [
  { id: 'post-a-relay', title: 'Post a relay', count: 1 },
  { id: 'post-10-relays', title: 'Post 10 Relays', count: 10 },
  { id: 'post-50-relays', title: 'Post 50 relays', count: 50 },
];

export function relayPostsUserPath(userId: number): string {
  return `/relay/posts/user/${String(userId)}`;
}

export function memberProfilePath(username: string): string {
  return `/member/${encodeURIComponent(username)}`;
}

/**
Only `.relay__post-card` — nested `data-post-id` on media/links can double-count.
*/
export function countRelayPostsFromDocument(document_: Document): number {
  const ids = new Set<string>();
  for (const card of document_.querySelectorAll(
    '.relay__post-card[data-post-id]',
  )) {
    // getAttribute keeps unit tests (no HTMLElement/dataset) working.
    // eslint-disable-next-line unicorn/dom-node-dataset -- testable without DOM HTMLElement
    const id = card.getAttribute('data-post-id')?.trim();
    if (id) {
      ids.add(id);
    }
  }
  return ids.size;
}

export function readRelayUserIdFromDocument(
  document_: Document,
): number | undefined {
  for (const link of document_.querySelectorAll<HTMLAnchorElement>(
    'a[href*="/relay/posts/user/"]',
  )) {
    const match = /\/relay\/posts\/user\/(\d+)/i.exec(
      link.getAttribute('href') ?? '',
    );
    if (!match?.[1]) {
      continue;
    }
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

export function relayPostTargetForId(id: string): number | undefined {
  return RELAY_POST_THRESHOLDS.find((row) => row.id === id)?.count;
}

export function nextRelayPostTarget(count: number): number | undefined {
  for (const row of RELAY_POST_THRESHOLDS) {
    if (count < row.count) {
      return row.count;
    }
  }
  return undefined;
}

/**
Highest relay-post achievement threshold (today 50; grows if a Post 100 tier is added).
*/
export function highestRelayPostThreshold(): number {
  let max = 0;
  for (const row of RELAY_POST_THRESHOLDS) {
    max = Math.max(max, row.count);
  }
  return max;
}

/**
Floor from earned relay-post tiers. Deleted posts still count on AWA's side,
so a scraped live list can under-count after deletes.
*/
export function relayPostCountFloorFromItems(
  items: Record<string, AchievementProgress>,
): number {
  let floor = 0;
  for (const row of RELAY_POST_THRESHOLDS) {
    if (items[row.id]?.isEarned === true) {
      floor = Math.max(floor, row.count);
    }
  }
  return floor;
}

/**
`max(live posts, highest earned tier, automation credited)`. `isEstimate` when
the result is above the live scrape (or the live scrape is missing).
*/
export function effectiveRelayPostCount(
  scrapedCount: number | undefined,
  items: Record<string, AchievementProgress>,
  creditedCount = 0,
): { count: number; isEstimate: boolean } {
  const floor = relayPostCountFloorFromItems(items);
  const live = scrapedCount ?? 0;
  const count = Math.max(live, floor, creditedCount);
  return {
    count,
    isEstimate: scrapedCount === undefined || count > live,
  };
}

/**
True when the highest relay-post tier is earned or effective count meets that threshold.
*/
export function isRelayPostTargetReached(
  scrapedCount: number | undefined,
  items: Record<string, AchievementProgress>,
  creditedCount = 0,
): boolean {
  const target = highestRelayPostThreshold();
  const highest = RELAY_POST_THRESHOLDS.find((row) => row.count === target);
  if (highest && items[highest.id]?.isEarned === true) {
    return true;
  }
  return (
    effectiveRelayPostCount(scrapedCount, items, creditedCount).count >= target
  );
}

/**
Promote relay-post chain ranks from a live post count. Never demotes a
previously earned card (AWA credit can lag behind the posts page).
*/
export function applyRelayPostCountToItems(
  items: Record<string, AchievementProgress>,
  postCount: number,
): Record<string, AchievementProgress> {
  const next: Record<string, AchievementProgress> = { ...items };
  for (const row of RELAY_POST_THRESHOLDS) {
    const isEarnedByCount = postCount >= row.count;
    const existing = next[row.id];
    if (existing?.isEarned === true) {
      continue;
    }
    const definition = ACHIEVEMENTS.find(
      (achievement) => achievement.id === row.id,
    );
    next[row.id] = {
      id: row.id,
      title: definition?.title ?? row.title,
      isEarned: isEarnedByCount,
    };
  }
  return next;
}

export function withRelayPostCount(
  snapshot: AchievementSnapshot,
  postCount: number,
  userId?: number,
): AchievementSnapshot {
  const credited = Math.max(
    snapshot.relayPostCreditedCount ?? 0,
    postCount,
    relayPostCountFloorFromItems(snapshot.items),
  );
  const items = applyRelayPostCountToItems(snapshot.items, credited);
  const earnedKnown = Object.values(items).filter(
    (item) => item.isEarned,
  ).length;
  const result: AchievementSnapshot = {
    ...snapshot,
    items,
    relayPostCount: postCount,
    relayPostCreditedCount: credited,
    earnedCount: Math.max(snapshot.earnedCount, earnedKnown),
  };
  if (userId !== undefined) {
    result.userId = userId;
  } else if (snapshot.userId !== undefined) {
    result.userId = snapshot.userId;
  }
  return result;
}

/**
Raise the automation high-water mark used for progress UI and stop decisions.
*/
export function withRelayPostCreditedCount(
  snapshot: AchievementSnapshot,
  creditedCount: number,
): AchievementSnapshot {
  const credited = Math.max(
    snapshot.relayPostCreditedCount ?? 0,
    creditedCount,
    relayPostCountFloorFromItems(snapshot.items),
    snapshot.relayPostCount ?? 0,
  );
  const items = applyRelayPostCountToItems(snapshot.items, credited);
  const earnedKnown = Object.values(items).filter(
    (item) => item.isEarned,
  ).length;
  return {
    ...snapshot,
    items,
    relayPostCreditedCount: credited,
    earnedCount: Math.max(snapshot.earnedCount, earnedKnown),
  };
}

import { describe, expect, it } from 'vitest';

import {
  applyRelayPostCountToItems,
  countRelayPostsFromDocument,
  effectiveRelayPostCount,
  highestRelayPostThreshold,
  isRelayPostTargetReached,
  nextRelayPostTarget,
  relayPostCountFloorFromItems,
  relayPostTargetForId,
  withRelayPostCount,
  withRelayPostCreditedCount,
} from '../../src/achievements/relayProgress';
import type { AchievementSnapshot } from '../../src/achievements/scraper';

function card(id: string): Element {
  return {
    getAttribute: (name: string) => (name === 'data-post-id' ? id : null),
  } as unknown as Element;
}

function mockRelayDocument(ids: string[]): Document {
  const cards = ids.map((id) => card(id));
  return {
    querySelectorAll: (selector: string) => {
      if (selector.includes('relay__post-card')) {
        return cards as unknown as NodeListOf<Element>;
      }
      return [] as unknown as NodeListOf<Element>;
    },
  } as unknown as Document;
}

describe('countRelayPostsFromDocument', () => {
  it('counts unique relay__post-card ids only', () => {
    expect(
      countRelayPostsFromDocument(
        mockRelayDocument([
          'a',
          'b',
          'c',
          'd',
          'e',
          'f',
          'g',
          'h',
        ]),
      ),
    ).toBe(8);
  });

  it('dedupes duplicate card ids', () => {
    expect(
      countRelayPostsFromDocument(mockRelayDocument(['a', 'a', 'b'])),
    ).toBe(2);
  });
});

describe('applyRelayPostCountToItems', () => {
  it('marks Post a relay earned at 1+ and leaves Post 10 unearned at 8', () => {
    const items = applyRelayPostCountToItems({}, 8);
    expect(items['post-a-relay']?.isEarned).toBe(true);
    expect(items['post-10-relays']?.isEarned).toBe(false);
    expect(items['post-50-relays']?.isEarned).toBe(false);
  });

  it('marks Post 10 earned at 10+', () => {
    const items = applyRelayPostCountToItems({}, 10);
    expect(items['post-a-relay']?.isEarned).toBe(true);
    expect(items['post-10-relays']?.isEarned).toBe(true);
    expect(items['post-50-relays']?.isEarned).toBe(false);
  });

  it('never demotes a previously earned tier', () => {
    const items = applyRelayPostCountToItems(
      {
        'post-10-relays': {
          id: 'post-10-relays',
          title: 'Post 10 Relays',
          isEarned: true,
        },
      },
      3,
    );
    expect(items['post-10-relays']?.isEarned).toBe(true);
    expect(items['post-a-relay']?.isEarned).toBe(true);
  });
});

describe('withRelayPostCount / targets', () => {
  it('stores count and userId on the snapshot', () => {
    const base: AchievementSnapshot = {
      scrapedAt: new Date().toISOString(),
      username: 'UpDownLeftDie',
      earnedCount: 90,
      totalCount: 118,
      items: {},
    };
    const next = withRelayPostCount(base, 8, 4042873);
    expect(next.relayPostCount).toBe(8);
    expect(next.userId).toBe(4042873);
    expect(next.items['post-a-relay']?.isEarned).toBe(true);
    expect(next.items['post-10-relays']?.isEarned).toBe(false);
  });

  it('resolves next target thresholds', () => {
    expect(relayPostTargetForId('post-10-relays')).toBe(10);
    expect(nextRelayPostTarget(8)).toBe(10);
    expect(nextRelayPostTarget(10)).toBe(50);
    expect(nextRelayPostTarget(50)).toBeUndefined();
  });
});

describe('effectiveRelayPostCount', () => {
  it('floors at highest earned tier when live list under-counts deletes', () => {
    const items = {
      'post-a-relay': {
        id: 'post-a-relay',
        title: 'Post a relay',
        isEarned: true,
      },
      'post-10-relays': {
        id: 'post-10-relays',
        title: 'Post 10 Relays',
        isEarned: true,
      },
    };
    expect(relayPostCountFloorFromItems(items)).toBe(10);
    expect(effectiveRelayPostCount(9, items)).toEqual({
      count: 10,
      isEstimate: true,
    });
  });

  it('uses live count when it is at or above the earned floor', () => {
    const items = {
      'post-10-relays': {
        id: 'post-10-relays',
        title: 'Post 10 Relays',
        isEarned: true,
      },
    };
    expect(effectiveRelayPostCount(12, items)).toEqual({
      count: 12,
      isEstimate: false,
    });
  });
});

describe('relay post target sync', () => {
  it('exposes the highest configured threshold', () => {
    expect(highestRelayPostThreshold()).toBe(50);
  });

  it('after Post 10 unlocks, remaining toward 50 uses floor 10 not a stale start', () => {
    const startLive = 5;
    const afterUnlock = {
      'post-a-relay': {
        id: 'post-a-relay',
        title: 'Post a relay',
        isEarned: true,
      },
      'post-10-relays': {
        id: 'post-10-relays',
        title: 'Post 10 Relays',
        isEarned: true,
      },
      'post-50-relays': {
        id: 'post-50-relays',
        title: 'Post 50 relays',
        isEarned: false,
      },
    };
    const staleRemaining = highestRelayPostThreshold() - startLive;
    const synced = effectiveRelayPostCount(9, afterUnlock).count;
    const remaining = highestRelayPostThreshold() - synced;
    expect(staleRemaining).toBe(45);
    expect(synced).toBe(10);
    expect(remaining).toBe(40);
    expect(isRelayPostTargetReached(9, afterUnlock)).toBe(false);
  });

  it('stops when Post 50 is earned even if live count is lower', () => {
    const items = {
      'post-50-relays': {
        id: 'post-50-relays',
        title: 'Post 50 relays',
        isEarned: true,
      },
    };
    expect(isRelayPostTargetReached(30, items)).toBe(true);
  });

  it('stops when effective count reaches the highest threshold', () => {
    expect(isRelayPostTargetReached(50, {})).toBe(true);
    expect(isRelayPostTargetReached(49, {})).toBe(false);
  });

  it('uses automation credited count so UI can climb between tier unlocks', () => {
    const items = {
      'post-10-relays': {
        id: 'post-10-relays',
        title: 'Post 10 Relays',
        isEarned: true,
      },
    };
    expect(effectiveRelayPostCount(9, items, 15)).toEqual({
      count: 15,
      isEstimate: true,
    });
    const bumped = withRelayPostCreditedCount(
      {
        scrapedAt: new Date().toISOString(),
        username: 'x',
        earnedCount: 1,
        totalCount: 3,
        items,
        relayPostCount: 9,
        relayPostCreditedCount: 10,
      },
      16,
    );
    expect(bumped.relayPostCreditedCount).toBe(16);
    expect(isRelayPostTargetReached(9, items, 50)).toBe(true);
  });
});

describe('advisor credit display', () => {
  it('shows credited progress above the earned floor', async () => {
    const { buildAchievementTodos } = await import(
      '../../src/achievements/advisor'
    );
    const { defaultAchievementSettings } = await import(
      '../../src/achievements/settings'
    );
    const todos = buildAchievementTodos(
      {
        scrapedAt: new Date().toISOString(),
        username: 'x',
        userId: 1,
        earnedCount: 2,
        totalCount: 3,
        relayPostCount: 9,
        relayPostCreditedCount: 16,
        items: {
          'post-a-relay': {
            id: 'post-a-relay',
            title: 'Post a relay',
            isEarned: true,
          },
          'post-10-relays': {
            id: 'post-10-relays',
            title: 'Post 10 Relays',
            isEarned: true,
          },
          'post-50-relays': {
            id: 'post-50-relays',
            title: 'Post 50 relays',
            isEarned: false,
          },
        },
      },
      defaultAchievementSettings,
    );
    const post50 = todos.find((todo) => /post 50 relays/i.test(todo.text));
    expect(post50?.text).toBe('Post 50 relays (~16/50)');
  });
});

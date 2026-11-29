import { describe, expect, it } from 'vitest';

import { unearnedTwitchAchievementGroups } from '../../src/achievements/twitchWatchGroups';
import type { AchievementSnapshot } from '../../src/achievements/scraper';
import { normalizeTwitchPickRuleOrder } from '../../src/artifacts/settings';
import {
  pickTwitchStream,
  twitchStreamPreferenceRank,
  type TwitchPreferenceContext,
  type TwitchStream,
} from '../../src/artifacts/ui/twitchPick';

function snapshot(
  items: AchievementSnapshot['items'],
): AchievementSnapshot {
  return {
    scrapedAt: new Date().toISOString(),
    username: 'tester',
    earnedCount: 0,
    totalCount: 10,
    items,
  };
}

function stream(
  login: string,
  group: TwitchStream['group'],
  title = 'playing',
): TwitchStream {
  return {
    login,
    displayName: login,
    title,
    url: `https://www.twitch.tv/${login}`,
    group,
  };
}

describe('unearnedTwitchAchievementGroups', () => {
  it('returns empty without a snapshot', () => {
    expect(unearnedTwitchAchievementGroups(undefined).size).toBe(0);
  });

  it('ignores missing keys (unknown, not assumed incomplete)', () => {
    expect(unearnedTwitchAchievementGroups(snapshot({})).size).toBe(0);
  });

  it('flags hive when a hive watch achievement is known-unearned', () => {
    const groups = unearnedTwitchAchievementGroups(
      snapshot({
        'watch-10-hours-of-twitch-tv-on-hive-channels': {
          id: 'watch-10-hours-of-twitch-tv-on-hive-channels',
          title: 'Watch 10 hours of Twitch.tv on Hive channels',
          isEarned: false,
        },
      }),
    );
    expect([...groups]).toEqual(['hive']);
  });

  it('flags nexus when a nexus watch achievement is known-unearned', () => {
    const groups = unearnedTwitchAchievementGroups(
      snapshot({
        'watch-10-hours-of-twitch-on-nexus-channels': {
          id: 'watch-10-hours-of-twitch-on-nexus-channels',
          title: 'Watch 10 hours of Twitch on Nexus channels',
          isEarned: false,
        },
      }),
    );
    expect([...groups]).toEqual(['nexus']);
  });

  it('omits groups whose scraped items are all earned', () => {
    const groups = unearnedTwitchAchievementGroups(
      snapshot({
        'watch-10-hours-of-twitch-tv-on-hive-channels': {
          id: 'watch-10-hours-of-twitch-tv-on-hive-channels',
          title: 'Watch 10 hours of Twitch.tv on Hive channels',
          isEarned: true,
        },
        'watch-100-hours-of-twitch-tv-on-hive-channels': {
          id: 'watch-100-hours-of-twitch-tv-on-hive-channels',
          title: 'Watch 100 Hours of Twitch.tv on Hive channels',
          isEarned: true,
        },
        'watch-1000-hours-of-twitch-tv-on-hive-channels': {
          id: 'watch-1000-hours-of-twitch-tv-on-hive-channels',
          title: 'Watch 1000 Hours of Twitch.tv on Hive channels',
          isEarned: true,
        },
      }),
    );
    expect(groups.size).toBe(0);
  });
});

describe('pickTwitchStream 2× prefers unearned Hive/Nexus', () => {
  const streams = [
    stream('arena-star', 'featured'),
    stream('hive-live', 'hive'),
    stream('nexus-live', 'nexus'),
    stream('partner-live', 'partner'),
  ];

  it('doubleArp prefers unearned hive over featured', () => {
    const pick = pickTwitchStream(streams, {
      ruleOrder: ['doubleArp'],
      unearnedAchievementGroups: new Set(['hive']),
    });
    expect(pick?.reason).toBe('doubleArp');
    expect(pick?.stream.login).toBe('hive-live');
  });

  it('doubleArp prefers title match among unearned hive', () => {
    const hive = [
      stream('damienhaas', 'hive', 'Sunday stream'),
      stream('nothingbutskillz', 'hive', '[DROPS] Farming'),
      stream('trishahershberger', 'hive', 'Chill Stream'),
    ];
    const pick = pickTwitchStream(hive, {
      titlePreferRegex: /drops/i,
      ruleOrder: ['doubleArp', 'doubleArpTitle', 'title'],
      unearnedAchievementGroups: new Set(['hive']),
    });
    expect(pick?.reason).toBe('doubleArp');
    expect(pick?.stream.login).toBe('nothingbutskillz');
  });

  it('doubleArp falls back to any 2× when no unearned groups', () => {
    const pick = pickTwitchStream(streams, {
      ruleOrder: ['doubleArp'],
    });
    expect(pick?.reason).toBe('doubleArp');
    expect(['arena-star', 'hive-live', 'nexus-live']).toContain(
      pick?.stream.login,
    );
  });

  it('doubleArpTitle prefers unearned hive among title matches', () => {
    const titled = [
      stream('arena-star', 'featured', 'Drops enabled'),
      stream('hive-live', 'hive', 'Drops enabled'),
      stream('partner-live', 'partner', 'Drops enabled'),
    ];
    const pick = pickTwitchStream(titled, {
      titlePreferRegex: /drops/i,
      ruleOrder: ['doubleArpTitle'],
      unearnedAchievementGroups: new Set(['hive']),
    });
    expect(pick?.reason).toBe('doubleArpTitle');
    expect(pick?.stream.login).toBe('hive-live');
  });

  it('doubleArpTitle falls back to featured when hive has no title match', () => {
    const titled = [
      stream('arena-star', 'featured', 'Drops enabled'),
      stream('hive-live', 'hive', 'just chatting'),
    ];
    const pick = pickTwitchStream(titled, {
      titlePreferRegex: /drops/i,
      ruleOrder: ['doubleArpTitle', 'doubleArp'],
      unearnedAchievementGroups: new Set(['hive']),
    });
    expect(pick?.reason).toBe('doubleArpTitle');
    expect(pick?.stream.login).toBe('arena-star');
  });
});

describe('normalizeTwitchPickRuleOrder preferred migration', () => {
  it('prepends preferred when missing from older saves', () => {
    expect(
      normalizeTwitchPickRuleOrder([
        'doubleArpTitle',
        'doubleArp',
        'title',
        'followed',
      ]),
    ).toEqual([
      'preferred',
      'doubleArpTitle',
      'doubleArp',
      'title',
      'followed',
    ]);
  });
});

describe('twitchStreamPreferenceRank within-section ties', () => {
  it('ranks drops title above other hive when 2× is the first matching rule', () => {
    const context: TwitchPreferenceContext = {
      preferredLogins: [],
      blockedLogins: [],
      followedLogins: new Set(),
      titlePreferRegex: /drops/i,
      ruleOrder: ['doubleArp', 'doubleArpTitle', 'title', 'preferred', 'followed'],
      unearnedAchievementGroups: new Set(['hive']),
    };
    const drops = twitchStreamPreferenceRank(
      stream('nothingbutskillz', 'hive', '[DROPS] Farming'),
      context,
    );
    const chatting = twitchStreamPreferenceRank(
      stream('damienhaas', 'hive', 'Sunday stream'),
      context,
    );
    expect(drops.tier).toBe(chatting.tier);
    expect(drops.order).toBeLessThan(chatting.order);
  });
});

describe('pickTwitchStream preferred soft rule', () => {
  const streams = [
    stream('arena-star', 'featured'),
    stream('hive-live', 'hive'),
    stream('fooya', 'partner'),
  ];

  it('picks preferred in list order when preferred rule runs', () => {
    const pick = pickTwitchStream(streams, {
      preferredLogins: ['missing', 'fooya', 'hive-live'],
      ruleOrder: ['preferred', 'doubleArp'],
    });
    expect(pick?.reason).toBe('preferred');
    expect(pick?.stream.login).toBe('fooya');
  });

  it('can rank 2× above preferred so unearned hive wins while preferred is live', () => {
    const pick = pickTwitchStream(streams, {
      preferredLogins: ['fooya'],
      ruleOrder: ['doubleArp', 'preferred'],
      unearnedAchievementGroups: new Set(['hive']),
    });
    expect(pick?.reason).toBe('doubleArp');
    expect(pick?.stream.login).toBe('hive-live');
  });
});

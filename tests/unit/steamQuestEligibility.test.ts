import { describe, expect, it } from 'vitest';

import {
  STEAM_QUEST_ELIGIBILITY_RECHECK_MS,
  mergeSteamQuestRows,
  remainingSteamQuestRows,
  requiresSteamQuestEligibilityFetch,
  shouldFetchSteamQuestEligibility,
  steamQuestsCapFromRows,
  type SteamQuestRow,
  type SiteState,
} from '../../src/artifacts/siteState';

const NOW_MS = Date.UTC(2026, 11, 15, 20, 0, 0);

function paidIneligibleQuest(
  overrides: Partial<SteamQuestRow> = {},
): SteamQuestRow {
  return {
    name: 'Stream Train',
    href: '/steam/quests/stream-train',
    rewardArp: 25,
    status: 'incomplete',
    eligibility: 'ineligible',
    steamAppId: 12_345,
    isFree: false,
    eligibilityCheckedAt: new Date(NOW_MS).toISOString(),
    ...overrides,
  };
}

function siteWithQuests(quests: SteamQuestRow[]): SiteState {
  return {
    capsScrapedAt: new Date(NOW_MS).toISOString(),
    caps: {
      timeOnSite: 'unknown',
      watchTwitch: 'unknown',
      dailyCalendar: 'unknown',
      dailyQuests: 'unknown',
      discordPoll: 'unknown',
      steamCommunityEvent: 'unknown',
      steamQuests: steamQuestsCapFromRows(quests) ?? 'unknown',
    },
    gameVault: [],
    steamQuests: {
      scrapedAt: new Date(NOW_MS).toISOString(),
      quests,
    },
  };
}

describe('shouldFetchSteamQuestEligibility', () => {
  it('does not refetch fresh paid-ineligible within TTL', () => {
    const quest = paidIneligibleQuest();
    expect(
      shouldFetchSteamQuestEligibility(quest, { nowMs: NOW_MS }),
    ).toBe(false);
  });

  it('refetches paid-ineligible on Force Refresh', () => {
    const quest = paidIneligibleQuest();
    expect(
      shouldFetchSteamQuestEligibility(quest, { force: true, nowMs: NOW_MS }),
    ).toBe(true);
  });

  it('refetches paid-ineligible when eligibility check is stale', () => {
    const quest = paidIneligibleQuest({
      eligibilityCheckedAt: new Date(
        NOW_MS - STEAM_QUEST_ELIGIBILITY_RECHECK_MS - 1,
      ).toISOString(),
    });
    expect(
      shouldFetchSteamQuestEligibility(quest, { nowMs: NOW_MS }),
    ).toBe(true);
  });

  it('refetches when eligibilityCheckedAt is missing', () => {
    const quest = paidIneligibleQuest();
    delete quest.eligibilityCheckedAt;
    expect(
      shouldFetchSteamQuestEligibility(quest, { nowMs: NOW_MS }),
    ).toBe(true);
  });

  it('still fetches unknown eligibility', () => {
    const quest = paidIneligibleQuest({
      eligibility: 'unknown',
    });
    delete quest.isFree;
    delete quest.eligibilityCheckedAt;
    expect(shouldFetchSteamQuestEligibility(quest, { nowMs: NOW_MS })).toBe(
      true,
    );
  });
});

describe('paid ineligible → remaining quests after purchase recheck', () => {
  it('excludes fresh paid-ineligible from remaining and caps the week', () => {
    const quests = [paidIneligibleQuest()];
    const state = siteWithQuests(quests);
    expect(remainingSteamQuestRows(state)).toHaveLength(0);
    expect(steamQuestsCapFromRows(quests)).toBe('capped');
    expect(
      requiresSteamQuestEligibilityFetch(state, { nowMs: NOW_MS }),
    ).toBe(false);
  });

  it('after stale/force recheck marks eligible → remaining + available', () => {
    const quests = [
      paidIneligibleQuest({
        eligibility: 'eligible',
        eligibilityCheckedAt: new Date(NOW_MS).toISOString(),
      }),
    ];
    const state = siteWithQuests(quests);
    expect(remainingSteamQuestRows(state)).toEqual([
      expect.objectContaining({ name: 'Stream Train', rewardArp: 25 }),
    ]);
    expect(steamQuestsCapFromRows(quests)).toBe('available');
    expect(
      shouldFetchSteamQuestEligibility(quests[0]!, { nowMs: NOW_MS }),
    ).toBe(false);
  });
});

describe('mergeSteamQuestRows', () => {
  it('carries prior paid-ineligible + check timestamp across CC Incomplete scrape', () => {
    const prior = paidIneligibleQuest();
    const scraped: SteamQuestRow[] = [
      {
        name: 'Stream Train',
        href: '/steam/quests/stream-train',
        rewardArp: 25,
        status: 'incomplete',
        eligibility: 'unknown',
      },
    ];
    const merged = mergeSteamQuestRows(scraped, [prior]);
    expect(merged).toEqual([
      expect.objectContaining({
        eligibility: 'ineligible',
        isFree: false,
        steamAppId: 12_345,
        eligibilityCheckedAt: prior.eligibilityCheckedAt,
      }),
    ]);
    expect(
      shouldFetchSteamQuestEligibility(merged[0]!, { nowMs: NOW_MS }),
    ).toBe(false);
  });
});

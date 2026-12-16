import { describe, expect, it } from 'vitest';

import { applyAsceFeedToEvent, type AsceCommunityFeed } from '../../src/artifacts/asce';
import {
  breakDownCommunityEventPending,
  describeCommunityEventPendingParts,
  mergeCommunityEventScrape,
  type CommunityEventMilestone,
  type CommunityEventState,
} from '../../src/artifacts/siteState/communityEvent';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 12, 16, 17, 0);

function milestone(
  partial: CommunityEventMilestone,
): CommunityEventMilestone {
  return partial;
}

function nikkiMilestones(isAwarded: boolean): CommunityEventMilestone[] {
  return [
    milestone({
      index: 1,
      personalHoursRequired: 1,
      communityHoursRequired: 10_000,
      arpReward: 0,
      rewardLabel: 'In-Game Bundle 1',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 2,
      personalHoursRequired: 2,
      communityHoursRequired: 20_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 3,
      personalHoursRequired: 3,
      communityHoursRequired: 30_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 4,
      personalHoursRequired: 4,
      communityHoursRequired: 40_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 5,
      personalHoursRequired: 5,
      communityHoursRequired: 50_000,
      arpReward: 0,
      rewardLabel: 'In-Game Bundle 2',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 6,
      personalHoursRequired: 6,
      communityHoursRequired: 60_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 7,
      personalHoursRequired: 7,
      communityHoursRequired: 70_000,
      arpReward: 35,
      rewardLabel: '35 ARP',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 8,
      personalHoursRequired: 8,
      communityHoursRequired: 80_000,
      arpReward: 35,
      rewardLabel: '35 ARP',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 9,
      personalHoursRequired: 9,
      communityHoursRequired: 90_000,
      arpReward: 35,
      rewardLabel: '35 ARP',
      isCommunityUnlocked: true,
      isAwarded,
    }),
    milestone({
      index: 10,
      personalHoursRequired: 10,
      communityHoursRequired: 100_000,
      arpReward: 0,
      rewardLabel: '5 Fragments',
      isCommunityUnlocked: true,
      isAwarded,
    }),
  ];
}

function hotlineMilestones(): CommunityEventMilestone[] {
  return [
    milestone({
      index: 1,
      personalHoursRequired: 1,
      communityHoursRequired: 5_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: true,
      isAwarded: true,
    }),
    milestone({
      index: 2,
      personalHoursRequired: 2,
      communityHoursRequired: 10_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: true,
      isAwarded: false,
    }),
    milestone({
      index: 3,
      personalHoursRequired: 3,
      communityHoursRequired: 15_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: false,
      isAwarded: false,
    }),
    milestone({
      index: 4,
      personalHoursRequired: 4,
      communityHoursRequired: 20_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: false,
      isAwarded: false,
    }),
    milestone({
      index: 5,
      personalHoursRequired: 5,
      communityHoursRequired: 25_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: false,
      isAwarded: false,
    }),
    milestone({
      index: 6,
      personalHoursRequired: 6,
      communityHoursRequired: 30_000,
      arpReward: 20,
      rewardLabel: '20 ARP',
      isCommunityUnlocked: false,
      isAwarded: false,
    }),
    milestone({
      index: 7,
      personalHoursRequired: 7,
      communityHoursRequired: 35_000,
      arpReward: 35,
      rewardLabel: '35 ARP',
      isCommunityUnlocked: false,
      isAwarded: false,
    }),
    milestone({
      index: 8,
      personalHoursRequired: 8,
      communityHoursRequired: 40_000,
      arpReward: 35,
      rewardLabel: '35 ARP',
      isCommunityUnlocked: false,
      isAwarded: false,
    }),
  ];
}

function nikkiPrevious(url: string): CommunityEventState {
  return {
    scrapedAt: isoAt(NOW),
    url,
    title: 'Infinity Nikki Community Event',
    isLive: true,
    personalHours: 12,
    communityHours: 100_000,
    communityHoursCap: 100_000,
    communityHoursSource: 'asce',
    milestones: nikkiMilestones(true),
    pendingArp: 0,
    awardedArp: 185,
  };
}

function hotlineScrape(): CommunityEventState {
  return {
    scrapedAt: isoAt(NOW),
    url: '/steam/community-event/hotline-miami-community-event',
    title: 'Hotline Miami Community Event',
    isLive: true,
    personalHours: 1,
    communityHours: 12_691,
    communityHoursCap: 40_000,
    milestones: hotlineMilestones(),
    pendingArp: 20,
    awardedArp: 20,
  };
}

const hotlineFeed: AsceCommunityFeed = {
  game: 'hotline-miami-community-event',
  goalHours: 40_000,
  samples: [
    { at: '2026-12-16T16:00:00.000Z', hours: 12_424 },
    { at: '2026-12-16T17:00:00.000Z', hours: 12_691 },
  ],
  unlockedHours: [5_000, 10_000],
  gates: [
    { hours: 5_000, arpReward: 20, label: '20 ARP', unlocked: true },
    { hours: 10_000, arpReward: 20, label: '20 ARP', unlocked: true },
    { hours: 15_000, arpReward: 20, label: '20 ARP', unlocked: false },
    { hours: 20_000, arpReward: 20, label: '20 ARP', unlocked: false },
    { hours: 25_000, arpReward: 20, label: '20 ARP', unlocked: false },
    { hours: 30_000, arpReward: 20, label: '20 ARP', unlocked: false },
    { hours: 35_000, arpReward: 35, label: '35 ARP', unlocked: false },
    { hours: 40_000, arpReward: 35, label: '35 ARP', unlocked: false },
  ],
};

describe('Community Event rollover', () => {
  it('does not keep prior-event ARP gates after the live banner URL changes', () => {
    const previous = nikkiPrevious(
      '/steam/community-event/hotline-miami-community-event',
    );
    const merged = mergeCommunityEventScrape(hotlineScrape(), previous, {
      source: 'visit',
    });
    const pending = breakDownCommunityEventPending(merged);
    const parts = describeCommunityEventPendingParts(merged, 0.1);

    expect(merged.communityHours).toBe(12_691);
    expect(
      merged.milestones.some(
        (row) => row.communityHoursRequired === 90_000,
      ),
    ).toBe(false);
    expect(pending.waitingPersonalArp).toBe(20);
    expect(parts.text).toMatch(/play 1h more \(1h \/ 2h\)/);
    expect(parts.text).not.toMatch(/9h/);
  });

  it('treats a slug change as a new event even when the previous URL was rewritten', () => {
    const previous = nikkiPrevious(
      '/steam/community-event/infinity-nikki-community-event-1',
    );
    const merged = mergeCommunityEventScrape(hotlineScrape(), previous, {
      source: 'visit',
    });
    expect(merged.communityHours).toBe(12_691);
    expect(merged.milestones).toHaveLength(8);
    expect(breakDownCommunityEventPending(merged).waitingPersonalArp).toBe(20);
  });

  it('lets ASCE hours replace leftover prior-event community totals', () => {
    const stale: CommunityEventState = {
      ...hotlineScrape(),
      communityHours: 100_000,
      communityHoursCap: 40_000,
      communityHoursSource: 'asce',
      milestones: [...hotlineMilestones(), ...nikkiMilestones(false).slice(4)],
    };
    const applied = applyAsceFeedToEvent(stale, hotlineFeed);
    expect(applied?.communityHours).toBe(12_691);
    const pending = breakDownCommunityEventPending(applied ?? stale);
    expect(pending.waitingPersonalArp).toBe(20);
    expect(pending.waitingCommunityArp).toBe(0);
  });
});

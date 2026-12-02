import { describe, expect, it } from 'vitest';

import {
  resolveCommunityEventPlayPlan,
  type CommunityEventState,
} from '../../src/artifacts/siteState/communityEvent';
import { MS_PER_HOUR } from '../../src/core/time';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 12, 2, 9, 0);

function eventWith(options: {
  personalHours: number;
  communityHours: number;
  milestones: CommunityEventState['milestones'];
  samples?: CommunityEventState['communityHoursSamples'];
}): CommunityEventState {
  return {
    scrapedAt: isoAt(NOW),
    url: '/steam/community-event/test',
    title: 'Test',
    isLive: true,
    personalHours: options.personalHours,
    communityHours: options.communityHours,
    communityHoursCap: 100_000,
    communityHoursSamples: options.samples ?? [
      {
        at: new Date(NOW - MS_PER_HOUR).toISOString(),
        hours: options.communityHours - 350,
      },
      { at: new Date(NOW).toISOString(), hours: options.communityHours },
    ],
    communityHoursSource: 'asce',
    milestones: options.milestones,
    pendingArp: 0,
    awardedArp: 0,
    playEligibility: 'eligible',
  };
}

describe('resolveCommunityEventPlayPlan', () => {
  it('holds play for All-ARP% when only community-unlocked personal ARP remains', () => {
    const event = eventWith({
      personalHours: 4,
      communityHours: 86_000,
      milestones: [
        {
          index: 8,
          personalHoursRequired: 8,
          communityHoursRequired: 80_000,
          arpReward: 90,
          rewardLabel: '90 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
      ],
    });
    const plan = resolveCommunityEventPlayPlan(event, {
      allArpWaitMs: 17 * MS_PER_HOUR,
      hasAllArpInventory: true,
      hasAllArpEquipped: false,
      nowMs: NOW,
    });
    expect(plan.needPlayMs).toBe(4 * MS_PER_HOUR);
    expect(plan.startByMs).toBeUndefined();
    expect(plan.shouldHoldPlayForAllArp).toBe(true);
  });

  it('holds for All-ARP% even when grind would need to start before slots free', () => {
    // Need 5h personal for the 90k gate; community ETA ~6h → startBy ~1h < 17h
    // wait. Flat-at-unlock still loses to a later All-ARP% claim.
    const communityHours = 88_000;
    const event = eventWith({
      personalHours: 4,
      communityHours,
      milestones: [
        {
          index: 8,
          personalHoursRequired: 8,
          communityHoursRequired: 80_000,
          arpReward: 90,
          rewardLabel: '90 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
        {
          index: 9,
          personalHoursRequired: 9,
          communityHoursRequired: 90_000,
          arpReward: 35,
          rewardLabel: '35 ARP',
          isCommunityUnlocked: false,
          isAwarded: false,
        },
      ],
      samples: [
        // ~333 community-hours/hour → 2k remaining ≈ 6h
        {
          at: new Date(NOW - 3 * MS_PER_HOUR).toISOString(),
          hours: communityHours - 1000,
        },
        { at: new Date(NOW).toISOString(), hours: communityHours },
      ],
    });
    const plan = resolveCommunityEventPlayPlan(event, {
      allArpWaitMs: 17 * MS_PER_HOUR,
      hasAllArpInventory: true,
      hasAllArpEquipped: false,
      nowMs: NOW,
    });
    expect(plan.needPlayMs).toBe(5 * MS_PER_HOUR);
    expect(plan.startByMs).toBeDefined();
    expect(plan.startByMs!).toBeGreaterThanOrEqual(0);
    expect(plan.startByMs!).toBeLessThan(17 * MS_PER_HOUR);
    expect(plan.shouldHoldPlayForAllArp).toBe(true);
  });

  it('holds for All-ARP% when slots free before the grind must start', () => {
    const communityHours = 80_000;
    const event = eventWith({
      personalHours: 4,
      communityHours,
      milestones: [
        {
          index: 9,
          personalHoursRequired: 9,
          communityHoursRequired: 90_000,
          arpReward: 35,
          rewardLabel: '35 ARP',
          isCommunityUnlocked: false,
          isAwarded: false,
        },
      ],
      samples: [
        // ~100 community-hours/hour → 10k remaining ≈ 100h
        {
          at: new Date(NOW - MS_PER_HOUR).toISOString(),
          hours: communityHours - 100,
        },
        { at: new Date(NOW).toISOString(), hours: communityHours },
      ],
    });
    const plan = resolveCommunityEventPlayPlan(event, {
      allArpWaitMs: 17 * MS_PER_HOUR,
      hasAllArpInventory: true,
      hasAllArpEquipped: false,
      nowMs: NOW,
    });
    expect(plan.needPlayMs).toBe(5 * MS_PER_HOUR);
    expect(plan.startByMs).toBeDefined();
    expect(plan.startByMs!).toBeGreaterThan(17 * MS_PER_HOUR);
    expect(plan.shouldHoldPlayForAllArp).toBe(true);
  });

  it('does not hold when All-ARP% is already equipped', () => {
    const event = eventWith({
      personalHours: 4,
      communityHours: 86_000,
      milestones: [
        {
          index: 8,
          personalHoursRequired: 8,
          communityHoursRequired: 80_000,
          arpReward: 90,
          rewardLabel: '90 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
      ],
    });
    const plan = resolveCommunityEventPlayPlan(event, {
      allArpWaitMs: 0,
      hasAllArpInventory: true,
      hasAllArpEquipped: true,
      nowMs: NOW,
    });
    expect(plan.shouldHoldPlayForAllArp).toBe(false);
  });
});

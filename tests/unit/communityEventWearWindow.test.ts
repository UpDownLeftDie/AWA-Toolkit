import { describe, expect, it } from 'vitest';

import {
  communityEventClaimableArpInWearWindow,
  type CommunityEventState,
} from '../../src/artifacts/siteState/communityEvent';
import { COOLDOWN_MS } from '../../src/artifacts/settings';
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

describe('communityEventClaimableArpInWearWindow', () => {
  it('counts community-unlocked personal ARP when grind fits the wear window', () => {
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
    expect(
      communityEventClaimableArpInWearWindow(event, 0, COOLDOWN_MS, NOW),
    ).toBe(90);
    // 4h grind after a 17h wait still fits in a 24h lock.
    expect(
      communityEventClaimableArpInWearWindow(
        event,
        17 * MS_PER_HOUR,
        COOLDOWN_MS,
        NOW,
      ),
    ).toBe(90);
  });

  it('counts dual-gate ARP when personal grind after equip finishes by claim time in-window', () => {
    // Need 5h personal; community ETA ~6h; equip now → claim at ~6h in 24h lock.
    const communityHours = 88_000;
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
        {
          at: new Date(NOW - 3 * MS_PER_HOUR).toISOString(),
          hours: communityHours - 1000,
        },
        { at: new Date(NOW).toISOString(), hours: communityHours },
      ],
    });
    expect(
      communityEventClaimableArpInWearWindow(event, 0, COOLDOWN_MS, NOW),
    ).toBe(35);
  });

  it('skips dual-gate ARP when claim would land after the wear window', () => {
    // ETA ~100h; need 5h personal — claim far past a now→24h lock.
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
        {
          at: new Date(NOW - MS_PER_HOUR).toISOString(),
          hours: communityHours - 100,
        },
        { at: new Date(NOW).toISOString(), hours: communityHours },
      ],
    });
    expect(
      communityEventClaimableArpInWearWindow(event, 0, COOLDOWN_MS, NOW),
    ).toBe(0);
    // Equip when slots free near the unlock still captures it.
    expect(
      communityEventClaimableArpInWearWindow(
        event,
        90 * MS_PER_HOUR,
        COOLDOWN_MS,
        NOW,
      ),
    ).toBe(35);
  });

  it('still counts dual-gate ARP when community unlocks before equip if personal finishes in-window', () => {
    // Community ETA ~6h, slots free at 17h, need 5h play → claim at 22h.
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
        {
          at: new Date(NOW - 3 * MS_PER_HOUR).toISOString(),
          hours: communityHours - 1000,
        },
        { at: new Date(NOW).toISOString(), hours: communityHours },
      ],
    });
    expect(
      communityEventClaimableArpInWearWindow(
        event,
        17 * MS_PER_HOUR,
        COOLDOWN_MS,
        NOW,
      ),
    ).toBe(125);
  });
});

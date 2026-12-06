import { describe, expect, it, vi } from 'vitest';

import { ArtifactTier } from '../../src/artifacts/data';
import { buildContext } from '../../src/artifacts/optimizer/context';
import { optimize } from '../../src/artifacts/optimizer/index';
import { defaultArtifactSettings } from '../../src/artifacts/settings';
import {
  applyCommunityHoursUnlocks,
  breakDownCommunityEventPending,
  communityEventNonArpPersonalNeedMs,
  describeCommunityEventPendingParts,
  isNonArpRewardLabel,
  mergeCommunityEventScrape,
  resolveCommunityEventPlayPlan,
  upsertCommunityEventMilestoneGates,
  type CommunityEventState,
} from '../../src/artifacts/siteState/communityEvent';
import { buildActionPlan } from '../../src/artifacts/ui/actionPlan';
import { makeArtifact, makeSnapshot } from '../fixtures/artifactFactory';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 11, 27, 10, 0);

function eventWith(
  milestones: CommunityEventState['milestones'],
  communityHours: number,
): CommunityEventState {
  return {
    scrapedAt: isoAt(NOW),
    url: '/steam/community-event/infinity-nikki-community-event-1',
    title: 'Infinity Nikki',
    isLive: true,
    personalHours: 0,
    communityHours,
    communityHoursCap: 100_000,
    communityHoursSamples: [],
    communityHoursSource: 'asce',
    milestones,
    pendingArp: 0,
    awardedArp: 0,
    playEligibility: 'eligible',
  };
}

describe('Community Event non-ARP gates', () => {
  it('treats In-Game Bundle titles as non-ARP', () => {
    expect(isNonArpRewardLabel('In-Game Bundle 1')).toBe(true);
    expect(isNonArpRewardLabel('20 ARP')).toBe(false);
    expect(isNonArpRewardLabel('5 Fragments')).toBe(false);
  });

  it('does not inherit stale ARP onto an In-Game Bundle scrape', () => {
    const previous = eventWith(
      [
        {
          index: 1,
          personalHoursRequired: 1,
          communityHoursRequired: 10_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
      ],
      12_339,
    );
    const scraped = eventWith(
      [
        {
          index: 1,
          personalHoursRequired: 1,
          communityHoursRequired: 10_000,
          arpReward: 0,
          rewardLabel: 'In-Game Bundle 1',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
        {
          index: 2,
          personalHoursRequired: 2,
          communityHoursRequired: 20_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: false,
          isAwarded: false,
        },
      ],
      12_339,
    );

    const merged = mergeCommunityEventScrape(scraped, previous);
    const bundle = merged.milestones.find(
      (milestone) => milestone.communityHoursRequired === 10_000,
    );
    expect(bundle?.rewardLabel).toBe('In-Game Bundle 1');
    expect(bundle?.arpReward).toBe(0);

    const pending = breakDownCommunityEventPending(merged);
    expect(pending.waitingPersonalArp).toBe(0);
  });

  it('trusts visit scrape Awarded for Fragments over stale unawarded state', () => {
    const previous = eventWith(
      [
        {
          index: 10,
          personalHoursRequired: 10,
          communityHoursRequired: 100_000,
          arpReward: 0,
          rewardLabel: '5 Fragments',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
      ],
      100_000,
    );
    const scraped = eventWith(
      [
        {
          index: 10,
          personalHoursRequired: 10,
          communityHoursRequired: 100_000,
          arpReward: 0,
          rewardLabel: '5 Fragments',
          isCommunityUnlocked: true,
          isAwarded: true,
        },
      ],
      100_000,
    );
    scraped.personalHours = 12;

    const merged = mergeCommunityEventScrape(scraped, previous, {
      source: 'visit',
    });
    const fragments = merged.milestones.find(
      (milestone) => milestone.communityHoursRequired === 100_000,
    );
    expect(fragments?.isAwarded).toBe(true);

    const pending = breakDownCommunityEventPending({
      ...merged,
      personalHours: 12,
    });
    expect(pending.pendingNonArpCount).toBe(0);

    const parts = describeCommunityEventPendingParts({
      ...merged,
      personalHours: 12,
    });
    expect(parts.text).toBe('no unawarded rewards remaining');
  });

  it('does not fill ASCE ARP onto an In-Game Bundle at the same hours', () => {
    const milestones = upsertCommunityEventMilestoneGates(
      [
        {
          index: 1,
          personalHoursRequired: 1,
          communityHoursRequired: 10_000,
          arpReward: 0,
          rewardLabel: 'In-Game Bundle 1',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
      ],
      [
        {
          hours: 10_000,
          arpReward: 20,
          label: '20 ARP',
          unlocked: true,
        },
        {
          hours: 20_000,
          arpReward: 20,
          label: '20 ARP',
          unlocked: false,
        },
      ],
    );

    const bundle = milestones.find(
      (milestone) => milestone.communityHoursRequired === 10_000,
    );
    expect(bundle?.arpReward).toBe(0);
    expect(bundle?.rewardLabel).toBe('In-Game Bundle 1');

    const pending = breakDownCommunityEventPending(
      eventWith(milestones, 12_339),
    );
    expect(pending.waitingPersonalArp).toBe(0);
  });

  it('keeps first ARP gated on community hours with ASCE at ~12k', () => {
    const event = eventWith(
      [
        {
          index: 1,
          personalHoursRequired: 1,
          communityHoursRequired: 10_000,
          arpReward: 0,
          rewardLabel: 'In-Game Bundle 1',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
        {
          index: 2,
          personalHoursRequired: 2,
          communityHoursRequired: 20_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: false,
          isAwarded: false,
        },
      ],
      12_339,
    );
    const pending = breakDownCommunityEventPending(event);
    expect(pending.waitingPersonalArp).toBe(0);
    expect(pending.waitingCommunityArp).toBe(0);
    expect(pending.imminentArp).toBe(0);
    expect(pending.pendingNonArpCount).toBe(1);
    expect(pending.waitingPersonalNonArpLabels).toEqual(['In-Game Bundle 1']);
  });

  it('recommends personal play for fragment milestones (no ARP)', () => {
    const event: CommunityEventState = {
      ...eventWith(
        [
          {
            index: 10,
            personalHoursRequired: 10,
            communityHoursRequired: 100_000,
            arpReward: 0,
            rewardLabel: '5 Fragments',
            isCommunityUnlocked: true,
            isAwarded: false,
          },
        ],
        100_000,
      ),
      personalHours: 8,
    };
    const pending = breakDownCommunityEventPending(event);
    expect(pending.pendingNonArpCount).toBe(1);
    expect(pending.waitingPersonalNonArpLabels).toEqual(['5 Fragments']);
    expect(communityEventNonArpPersonalNeedMs(event)).toBe(2 * 3_600_000);

    const parts = describeCommunityEventPendingParts(event);
    expect(parts.text).toMatch(/5 Fragments/);
    expect(parts.text).toMatch(/play 2h more/);

    const playPlan = resolveCommunityEventPlayPlan(event, {
      allArpWaitMs: 0,
      hasAllArpInventory: true,
      hasAllArpEquipped: false,
    });
    expect(playPlan.needPlayMs).toBe(2 * 3_600_000);
    // Fragments are not boosted — do not hold play for All-ARP%.
    expect(playPlan.shouldHoldPlayForAllArp).toBe(false);
  });

  it('lists fragment CE play on the action plan when no ARP remains', () => {
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const nowMs = NOW;
    const snapshot = makeSnapshot([
      makeArtifact('bali-arches', ArtifactTier.Interstellar, {
        equippedPosition: 1,
      }),
      makeArtifact('pn295', ArtifactTier.Interstellar, {
        equippedPosition: 2,
      }),
      makeArtifact('chai-stones', ArtifactTier.Interstellar, {
        equippedPosition: 3,
      }),
    ]);
    const event = {
      ...eventWith(
        [
          {
            index: 10,
            personalHoursRequired: 10,
            communityHoursRequired: 100_000,
            arpReward: 0,
            rewardLabel: '5 Fragments',
            isCommunityUnlocked: true,
            isAwarded: false,
          },
        ],
        100_000,
      ),
      personalHours: 8,
    };
    const state = {
      capsScrapedAt: isoAt(nowMs),
      caps: {
        timeOnSite: 'capped' as const,
        watchTwitch: 'capped' as const,
        dailyCalendar: 'capped' as const,
        dailyQuests: 'capped' as const,
        discordPoll: 'capped' as const,
        steamCommunityEvent: 'available' as const,
        steamQuests: 'capped' as const,
      },
      gameVault: [],
      communityEvent: event,
    };
    const result = optimize(
      buildContext(snapshot, defaultArtifactSettings, state, nowMs),
    );
    const todos = buildActionPlan(
      result,
      defaultArtifactSettings,
      state,
      nowMs,
    );
    const ce = todos.find((todo) => /Community Event/i.test(todo.text));
    expect(ce?.text).toMatch(/5 Fragments/);
    expect(ce?.text).toMatch(/play 2h more/);
  });

  it('clears sticky community-unlocks when live hours are still below the gate', () => {
    // Regression: "145 ARP unlocked — play 6h more (3h / 9h)" when only the
    // 10k bundle was actually unlocked (~12k community hours).
    const sticky = [
      {
        index: 1,
        personalHoursRequired: 1,
        communityHoursRequired: 10_000,
        arpReward: 0,
        rewardLabel: 'In-Game Bundle 1',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
      {
        index: 2,
        personalHoursRequired: 2,
        communityHoursRequired: 20_000,
        arpReward: 20,
        rewardLabel: '20 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
      {
        index: 3,
        personalHoursRequired: 3,
        communityHoursRequired: 30_000,
        arpReward: 20,
        rewardLabel: '20 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
      {
        index: 4,
        personalHoursRequired: 4,
        communityHoursRequired: 40_000,
        arpReward: 20,
        rewardLabel: '20 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
      {
        index: 6,
        personalHoursRequired: 6,
        communityHoursRequired: 60_000,
        arpReward: 20,
        rewardLabel: '20 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
      {
        index: 7,
        personalHoursRequired: 7,
        communityHoursRequired: 70_000,
        arpReward: 35,
        rewardLabel: '35 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
      {
        index: 8,
        personalHoursRequired: 8,
        communityHoursRequired: 80_000,
        arpReward: 35,
        rewardLabel: '35 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
      {
        index: 9,
        personalHoursRequired: 9,
        communityHoursRequired: 90_000,
        arpReward: 35,
        rewardLabel: '35 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
    ];
    const cleared = applyCommunityHoursUnlocks(sticky, 12_339);
    expect(
      cleared.filter((milestone) => milestone.isCommunityUnlocked).map(
        (milestone) => milestone.communityHoursRequired,
      ),
    ).toEqual([10_000]);

    const pending = breakDownCommunityEventPending({
      ...eventWith(cleared, 12_339),
      personalHours: 3,
    });
    expect(pending.waitingPersonalArp).toBe(0);
  });

  it('does not keep previous unlock when the scrape shows the gate locked', () => {
    const previous = eventWith(
      [
        {
          index: 2,
          personalHoursRequired: 2,
          communityHoursRequired: 20_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
      ],
      12_339,
    );
    const scraped = eventWith(
      [
        {
          index: 2,
          personalHoursRequired: 2,
          communityHoursRequired: 20_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: false,
          isAwarded: false,
        },
      ],
      12_339,
    );
    const merged = mergeCommunityEventScrape(scraped, previous);
    const arp20 = merged.milestones.find(
      (milestone) => milestone.communityHoursRequired === 20_000,
    );
    expect(arp20?.isCommunityUnlocked).toBe(false);
  });
});

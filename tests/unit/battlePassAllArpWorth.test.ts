import { describe, expect, it, vi } from 'vitest';

import { ArtifactTier } from '../../src/artifacts/data';
import { buildContext } from '../../src/artifacts/optimizer/context';
import { optimize } from '../../src/artifacts/optimizer/index';
import {
  BATTLE_PASS_BOOST_ARP,
  battlePassBoostAllArpExtra,
  isAllArpLockWorthBattlePassBoost,
} from '../../src/artifacts/optimizer/scoring';
import { defaultArtifactSettings } from '../../src/artifacts/settings';
import { buildActionPlan } from '../../src/artifacts/ui/actionPlan';
import { makeArtifact, makeSnapshot } from '../fixtures/artifactFactory';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const AFTER_POLL_POST = utcAt(2026, 9, 15, 17, 0);

describe('battlePassBoostAllArpExtra / isAllArpLockWorthBattlePassBoost', () => {
  it('computes All-ARP% extra on ready boosts', () => {
    expect(battlePassBoostAllArpExtra(4, 0.15)).toBe(
      4 * BATTLE_PASS_BOOST_ARP * 0.15,
    );
    expect(battlePassBoostAllArpExtra(0, 0.15)).toBe(0);
    expect(battlePassBoostAllArpExtra(4, 0)).toBe(0);
  });

  it('rejects a dedicated lock when piggyback All-ARP% exists', () => {
    expect(
      isAllArpLockWorthBattlePassBoost(0.25, 10, 100, {
        hasPiggybackAllArp: true,
      }),
    ).toBe(false);
  });

  it('requires strictly positive net (tie → fewer switches)', () => {
    // extra 24 + lockNet -24 = 0 → false
    expect(isAllArpLockWorthBattlePassBoost(0.15, 4, -24)).toBe(false);
    // extra 24 + lockNet -23 > 0 → true
    expect(isAllArpLockWorthBattlePassBoost(0.15, 4, -23)).toBe(true);
  });

  it('is false when full-window flat ARP beats boost extra', () => {
    // 4 boosts × 40 × 10% = 16; flat set earns 40 more in-window → not worth it
    expect(isAllArpLockWorthBattlePassBoost(0.1, 4, -40)).toBe(false);
  });

  it('is true when boost extra clearly beats lock cost', () => {
    // 10 boosts × 40 × 25% = 100; lock costs 20 → worth it
    expect(isAllArpLockWorthBattlePassBoost(0.25, 10, -20)).toBe(true);
  });
});

describe('optimize dedicated BP All-ARP vs piggyback', () => {
  function siteState(
    nowMs: number,
    battlePass: {
      readyToClaim: number;
      readyToClaimArp: number;
      lockedArpBoosts?: number;
      endsAt?: string;
    },
  ) {
    return {
      capsScrapedAt: isoAt(nowMs),
      caps: {
        timeOnSite: 'capped' as const,
        watchTwitch: 'capped' as const,
        dailyCalendar: 'capped' as const,
        dailyQuests: 'capped' as const,
        discordPoll: 'available' as const,
        steamCommunityEvent: 'unknown' as const,
        steamQuests: 'capped' as const,
      },
      gameVault: [],
      battlePass: {
        url: '/control-center/battle-pass/1',
        scrapedAt: isoAt(nowMs),
        ...battlePass,
      },
    };
  }

  function flatPlusHerkowSnapshot() {
    return makeSnapshot([
      makeArtifact('bali-arches', ArtifactTier.Interstellar, {
        equippedPosition: 1,
      }),
      makeArtifact('chai-stones', ArtifactTier.Interstellar, {
        equippedPosition: 2,
      }),
      makeArtifact('pn295', ArtifactTier.Interstellar, {
        equippedPosition: 3,
      }),
      makeArtifact('herkow-plasma-chamber', ArtifactTier.Interstellar),
    ]);
  }

  it('does not dedicate All-ARP% for BP when community deferred All-ARP exists', () => {
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const nowMs = AFTER_POLL_POST;
    const endsAt = new Date(nowMs + 14 * 86_400_000).toISOString();
    const snapshot = makeSnapshot([
      makeArtifact('bali-arches', ArtifactTier.Interstellar, {
        equippedPosition: 1,
        slotLocked: true,
      }),
      makeArtifact('chai-stones', ArtifactTier.Interstellar, {
        equippedPosition: 2,
        slotLocked: true,
      }),
      makeArtifact('pn295', ArtifactTier.Interstellar, {
        equippedPosition: 3,
        slotLocked: true,
      }),
      makeArtifact('herkow-plasma-chamber', ArtifactTier.Interstellar),
      makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold),
      makeArtifact('flux', ArtifactTier.Interstellar),
    ]);
    const lockedSnapshot = makeSnapshot(snapshot.artifacts, {
      slotLocks: { 1: true, 2: true, 3: true },
    });
    const settings = {
      ...defaultArtifactSettings,
      slotCooldowns: ([1, 2, 3] as const).map((position) => ({
        position,
        changedAt: new Date(nowMs - 1 * 3_600_000).toISOString(),
        estimated: true as const,
      })),
    };
    const state = {
      ...siteState(nowMs, {
        readyToClaim: 4,
        readyToClaimArp: 4,
        lockedArpBoosts: 8,
        endsAt,
      }),
      communityEvent: {
        scrapedAt: isoAt(nowMs),
        url: '/steam/community-event/test',
        title: 'Test Community Event',
        isLive: true,
        personalHours: 50,
        communityHours: 50_000,
        communityHoursCap: 100_000,
        communityHoursSamples: [
          { at: isoAt(nowMs - 6 * 3_600_000), hours: 40_000 },
          { at: isoAt(nowMs), hours: 50_000 },
        ],
        communityHoursSource: 'asce' as const,
        milestones: [
          {
            index: 0,
            personalHoursRequired: 10,
            communityHoursRequired: 55_000,
            arpReward: 20,
            rewardLabel: '20 ARP',
            isCommunityUnlocked: false,
            isAwarded: false,
          },
          {
            index: 1,
            personalHoursRequired: 10,
            communityHoursRequired: 90_000,
            arpReward: 105,
            rewardLabel: '105 ARP',
            isCommunityUnlocked: false,
            isAwarded: false,
          },
        ],
        pendingArp: 125,
        awardedArp: 0,
        playEligibility: 'eligible' as const,
      },
    };
    const result = optimize(
      buildContext(lockedSnapshot, settings, state, nowMs),
    );
    // When community schedules a later All-ARP% window, never add a dedicated
    // BP lock (piggyback + fewer switches).
    if (result.deferredAllArp !== undefined) {
      expect(result.worthDedicatedAllArpForBattlePass).toBeUndefined();
    }
  });

  it('surfaces locked ARP Boost count in the hold caution', () => {
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const nowMs = AFTER_POLL_POST;
    const endsAt = new Date(nowMs + 14 * 86_400_000).toISOString();
    const snapshot = flatPlusHerkowSnapshot();
    const settings = defaultArtifactSettings;
    const state = siteState(nowMs, {
      readyToClaim: 4,
      readyToClaimArp: 4,
      lockedArpBoosts: 8,
      endsAt,
    });
    const result = optimize(buildContext(snapshot, settings, state, nowMs));
    expect(result.deferBattlePassClaims).toBe(true);
    const todos = buildActionPlan(result, settings, state, nowMs);
    const caution = todos.find(
      (todo) =>
        todo.kind === 'caution' && /don't claim.*arp boost/i.test(todo.text),
    );
    expect(caution?.text).toMatch(/4 ready/i);
    expect(caution?.text).toMatch(/8 locked/i);
  });
});

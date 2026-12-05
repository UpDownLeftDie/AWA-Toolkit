import { describe, expect, it, vi } from 'vitest';

import { ArtifactTier } from '../../src/artifacts/data';
import { buildContext } from '../../src/artifacts/optimizer/context';
import { optimize } from '../../src/artifacts/optimizer/index';
import { defaultArtifactSettings } from '../../src/artifacts/settings';
import { buildActionPlan } from '../../src/artifacts/ui/actionPlan';
import { makeArtifact, makeSnapshot } from '../fixtures/artifactFactory';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const MIDDAY = utcAt(2026, 9, 15, 17, 0);

function allArpOwnedUnequippedSnapshot() {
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
    makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold),
    makeArtifact('flux', ArtifactTier.Interstellar),
    makeArtifact('herkow-plasma-chamber', ArtifactTier.Interstellar),
  ]);
}

describe('Community Event action-plan order', () => {
  it('keeps Community Event hours after Equip All-ARP% (and after Twitch)', () => {
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const nowMs = MIDDAY;
    const snapshot = allArpOwnedUnequippedSnapshot();
    const settings = defaultArtifactSettings;
    const state = {
      capsScrapedAt: isoAt(nowMs),
      caps: {
        timeOnSite: 'capped' as const,
        watchTwitch: 'available' as const,
        dailyCalendar: 'capped' as const,
        dailyQuests: 'capped' as const,
        discordPoll: 'capped' as const,
        steamCommunityEvent: 'available' as const,
        steamQuests: 'capped' as const,
      },
      gameVault: [],
      watchTwitch: {
        scrapedAt: isoAt(nowMs),
        baseArp: 0,
        bonusArp: 0,
        timeWatched: 0,
        isUnderCap: true,
        capArp: 15,
        remainingMs: 2 * 3_600_000,
      },
      communityEvent: {
        scrapedAt: isoAt(nowMs),
        url: '/steam/community-event/test',
        title: 'Test Community Event',
        isLive: true,
        personalHours: 10,
        communityHours: 80_000,
        communityHoursCap: 150_000,
        communityHoursSamples: [],
        communityHoursSource: 'asce' as const,
        milestones: [
          {
            index: 0,
            personalHoursRequired: 50,
            communityHoursRequired: 50_000,
            arpReward: 125,
            rewardLabel: '125 ARP',
            isCommunityUnlocked: true,
            isAwarded: false,
          },
        ],
        pendingArp: 125,
        awardedArp: 0,
        playEligibility: 'eligible' as const,
      },
    };

    const result = optimize(buildContext(snapshot, settings, state, nowMs));
    expect(result.hasAllArpOwned).toBe(true);
    expect(result.hasAllArpEquipped).toBe(false);

    const todos = buildActionPlan(result, settings, state, nowMs);
    const numbered = todos.filter((todo) => todo.kind !== 'caution');
    const twitchIdx = numbered.findIndex((todo) => /Watch Twitch/i.test(todo.text));
    const equipIdx = numbered.findIndex((todo) =>
      /Equip All-ARP% before playing more Community Event/i.test(todo.text),
    );
    const ceIdx = numbered.findIndex(
      (todo) =>
        /Community Event/i.test(todo.text) && !/Equip All-ARP%/i.test(todo.text),
    );

    expect(twitchIdx).toBeGreaterThanOrEqual(0);
    expect(equipIdx).toBeGreaterThanOrEqual(0);
    expect(ceIdx).toBeGreaterThanOrEqual(0);
    expect(numbered[ceIdx]?.urgency?.chain).toBe('after');
    // Play CE hours only after the All-ARP% guard.
    expect(equipIdx).toBeLessThan(ceIdx);
    // Twitch stays ahead of CE hours; it may sit before or after the equip
    // step depending on whether All-ARP% boosts the remaining watch window.
    expect(twitchIdx).toBeLessThan(ceIdx);
    if (numbered[twitchIdx]?.urgency?.chain === 'before') {
      expect(twitchIdx).toBeLessThan(equipIdx);
    } else {
      expect(equipIdx).toBeLessThan(twitchIdx);
    }
  });

  it('lists Equip All-ARP% while slots are on cooldown even if flat is ARP-best', () => {
    // Regression: matching flat loadout returned before the locked-CE warn,
    // so "play 4h more" showed with no equip step.
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const nowMs = MIDDAY;
    const snapshot = makeSnapshot(
      [
        makeArtifact('bali-arches', ArtifactTier.Interstellar, {
          equippedPosition: 1,
        }),
        makeArtifact('chai-stones', ArtifactTier.Interstellar, {
          equippedPosition: 2,
        }),
        makeArtifact('pn295', ArtifactTier.Interstellar, {
          equippedPosition: 3,
        }),
        makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold),
        makeArtifact('flux', ArtifactTier.Interstellar),
        makeArtifact('herkow-plasma-chamber', ArtifactTier.Interstellar),
      ],
      { slotLocks: { 1: true, 3: true } },
    );
    const settings = {
      ...defaultArtifactSettings,
      slotCooldowns: ([1, 2, 3] as const).map((position) => ({
        position,
        changedAt: new Date(nowMs - 6 * 3_600_000).toISOString(),
        estimated: true as const,
      })),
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
      communityEvent: {
        scrapedAt: isoAt(nowMs),
        url: '/steam/community-event/test',
        title: 'Test Community Event',
        isLive: true,
        personalHours: 4,
        communityHours: 86_000,
        communityHoursCap: 100_000,
        communityHoursSamples: [],
        communityHoursSource: 'asce' as const,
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
        pendingArp: 90,
        awardedArp: 0,
        playEligibility: 'eligible' as const,
      },
    };

    const result = optimize(buildContext(snapshot, settings, state, nowMs));
    expect(result.hasAllArpOwned).toBe(true);
    expect(result.hasAllArpEquipped).toBe(false);

    const todos = buildActionPlan(result, settings, state, nowMs);
    const numbered = todos.filter((todo) => todo.kind !== 'caution');
    const equipIdx = numbered.findIndex(
      (todo) =>
        /Slots on cooldown/i.test(todo.text) &&
        todo.reasons?.some((reason) =>
          /Equip All-ARP% before playing Community Event hours/i.test(
            reason.text,
          ),
        ),
    );
    const ceIdx = numbered.findIndex(
      (todo) =>
        /Community Event/i.test(todo.text) && !/Slots on cooldown/i.test(todo.text),
    );

    expect(equipIdx).toBeGreaterThanOrEqual(0);
    expect(ceIdx).toBeGreaterThanOrEqual(0);
    expect(equipIdx).toBeLessThan(ceIdx);
  });

  it('keeps a ready Equip All-ARP% for waiting personal CE (and does not offer immediate ARP claim)', () => {
    // Regression: when slots freed, auto-equip could lock a non-All-ARP% /
    // partial set so the Equip All-ARP% step vanished and Claim BP rose to #1.
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const nowMs = MIDDAY;
    const snapshot = allArpOwnedUnequippedSnapshot();
    const settings = defaultArtifactSettings;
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
      battlePass: {
        url: '/control-center/battle-pass/1',
        scrapedAt: isoAt(nowMs),
        readyToClaim: 6,
        readyToClaimArp: 6,
        endsAt: new Date(nowMs + 30 * 86_400_000).toISOString(),
      },
      communityEvent: {
        scrapedAt: isoAt(nowMs),
        url: '/steam/community-event/test',
        title: 'Test Community Event',
        isLive: true,
        personalHours: 4,
        communityHours: 86_000,
        communityHoursCap: 150_000,
        communityHoursSamples: [
          {
            at: new Date(nowMs - 3_600_000).toISOString(),
            hours: 85_900,
          },
          { at: new Date(nowMs).toISOString(), hours: 86_000 },
        ],
        communityHoursSource: 'asce' as const,
        milestones: [
          {
            index: 8,
            personalHoursRequired: 9,
            communityHoursRequired: 80_000,
            arpReward: 125,
            rewardLabel: '125 ARP',
            isCommunityUnlocked: true,
            isAwarded: false,
          },
          {
            index: 9,
            personalHoursRequired: 9,
            communityHoursRequired: 100_000,
            arpReward: 35,
            rewardLabel: '35 ARP',
            isCommunityUnlocked: false,
            isAwarded: false,
          },
        ],
        pendingArp: 125,
        awardedArp: 0,
        playEligibility: 'eligible' as const,
      },
    };

    const result = optimize(buildContext(snapshot, settings, state, nowMs));
    expect(result.hasAllArpOwned).toBe(true);
    expect(result.hasAllArpEquipped).toBe(false);
    expect(result.deferBattlePassClaims).toBe(true);

    const todos = buildActionPlan(result, settings, state, nowMs);
    const numbered = todos.filter((todo) => todo.kind !== 'caution');
    const equipAllArp = numbered.find(
      (todo) =>
        todo.equipCombo === 'allArp' &&
        /Equip All-ARP% before playing more Community Event/i.test(todo.text),
    );
    const immediateArpClaim = numbered.find(
      (todo) =>
        todo.claimBattlePass === true &&
        todo.claimBattlePassSkipArp !== true &&
        (todo.urgency?.readyAtMs ?? 0) <= 0 &&
        todo.urgency?.kind === 'action',
    );

    expect(equipAllArp).toBeDefined();
    expect(equipAllArp?.urgency?.readyAtMs ?? 0).toBe(0);
    expect(immediateArpClaim).toBeUndefined();
  });

  it('offers Equip best when a flatter set wins weeklyArp even with CE personal ARP waiting', () => {
    // Lifetime ARP only: CE boost is in the score, but flats can still win
    // the wear window — plan must follow `best`, not a keep-All-ARP rule.
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const nowMs = MIDDAY;
    const bali = makeArtifact('bali-arches', ArtifactTier.Interstellar, {
      equippedPosition: 1,
    });
    const flux = makeArtifact('flux', ArtifactTier.Interstellar, {
      equippedPosition: 2,
    });
    const cosmo = makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold, {
      equippedPosition: 3,
    });
    const pn295 = makeArtifact('pn295', ArtifactTier.Interstellar);
    const chai = makeArtifact('chai-stones', ArtifactTier.Interstellar);
    const snapshot = makeSnapshot([
      bali,
      flux,
      cosmo,
      pn295,
      chai,
      makeArtifact('herkow-plasma-chamber', ArtifactTier.Interstellar),
    ]);
    const settings = defaultArtifactSettings;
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
      communityEvent: {
        scrapedAt: isoAt(nowMs),
        url: '/steam/community-event/test',
        title: 'Test Community Event',
        isLive: true,
        personalHours: 5,
        communityHours: 90_000,
        communityHoursCap: 150_000,
        communityHoursSamples: [],
        communityHoursSource: 'asce' as const,
        milestones: [
          {
            index: 8,
            personalHoursRequired: 9,
            communityHoursRequired: 80_000,
            arpReward: 125,
            rewardLabel: '125 ARP',
            isCommunityUnlocked: true,
            isAwarded: false,
          },
        ],
        pendingArp: 125,
        awardedArp: 0,
        playEligibility: 'eligible' as const,
      },
    };

    const result = optimize(buildContext(snapshot, settings, state, nowMs));
    expect(result.hasAllArpEquipped).toBe(true);
    expect(result.current).toBeDefined();
    const flatBest = {
      ...result.current!,
      allArpPct: 0,
      weeklyArp: (result.current?.weeklyArp ?? 0) + 50,
      steamQuestsFlat: (result.current?.steamQuestsFlat ?? 0) + 10,
      artifacts: [bali, chai, pn295],
    };
    const patched = { ...result, best: flatBest };
    expect(patched.best.weeklyArp).toBeGreaterThan(patched.current!.weeklyArp);

    const todos = buildActionPlan(patched, settings, state, nowMs);
    const equipBest = todos.find(
      (todo) =>
        todo.equipCombo === 'best' && (todo.urgency?.readyAtMs ?? 0) <= 0,
    );
    expect(equipBest).toBeDefined();
  });
});


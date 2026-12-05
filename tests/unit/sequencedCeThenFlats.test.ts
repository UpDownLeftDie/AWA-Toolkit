import { describe, expect, it } from 'vitest';

import { ArtifactTier } from '../../src/artifacts/data';
import { buildContext } from '../../src/artifacts/optimizer/context';
import { optimize } from '../../src/artifacts/optimizer/index';
import {
  scoreBoostThenFlatsSchedule,
  sequencedCeThenFlatsWeeklyArp,
} from '../../src/artifacts/optimizer/search';
import { scoreCombo } from '../../src/artifacts/optimizer/scoring';
import { defaultArtifactSettings } from '../../src/artifacts/settings';
import { makeArtifact, makeSnapshot } from '../fixtures/artifactFactory';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 12, 5, 20, 37);

function ceWaitingPersonalState(nowMs: number) {
  return {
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
      title: 'Test',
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
}

function allArpPlusFlatsOwned(equippedAllArp: boolean) {
  const shelving = makeArtifact(
    'zorathian-cosmotheque',
    ArtifactTier.Gold,
    equippedAllArp ? { equippedPosition: 1 } : {},
  );
  const flux = makeArtifact(
    'flux',
    ArtifactTier.Interstellar,
    equippedAllArp ? { equippedPosition: 2 } : {},
  );
  const eye = makeArtifact('bali-arches', ArtifactTier.Interstellar, {
    equippedPosition: equippedAllArp ? 3 : 1,
  });
  const pn295 = makeArtifact(
    'pn295',
    ArtifactTier.Interstellar,
    equippedAllArp ? {} : { equippedPosition: 2 },
  );
  const chai = makeArtifact(
    'chai-stones',
    ArtifactTier.Interstellar,
    equippedAllArp ? {} : { equippedPosition: 3 },
  );
  return {
    shelving,
    flux,
    eye,
    pn295,
    chai,
    owned: [
      shelving,
      flux,
      eye,
      pn295,
      chai,
      makeArtifact('pn295-unstable-battery', ArtifactTier.Interstellar),
    ],
  };
}

describe('known-horizon boost then flats schedule', () => {
  it('keeps equipped All-ARP% as best when CE then Pn295 Twitch beats stripping now', () => {
    // Today Twitch capped; flat "wins" a single 24h wear only by counting
    // tomorrow's Twitch flats. Real play: finish CE on All-ARP%, then swap.
    const { shelving, flux, eye, pn295, chai, owned } =
      allArpPlusFlatsOwned(true);
    const ctx = buildContext(
      makeSnapshot(owned),
      defaultArtifactSettings,
      ceWaitingPersonalState(NOW),
      NOW,
    );
    const allArp = scoreCombo([shelving, flux, eye], ctx);
    const flat = scoreCombo([eye, pn295, chai], ctx);
    expect(flat.weeklyArp).toBeGreaterThan(allArp.weeklyArp);
    expect(scoreBoostThenFlatsSchedule(allArp, flat)).toBeGreaterThan(
      flat.weeklyArp,
    );
    expect(sequencedCeThenFlatsWeeklyArp(allArp, flat)).toBe(
      scoreBoostThenFlatsSchedule(allArp, flat),
    );

    const result = optimize(ctx);
    expect(result.current?.allArpPct ?? 0).toBeGreaterThan(0);
    expect(result.best?.allArpPct ?? 0).toBeGreaterThan(0);
    expect(result.best?.weeklyArp).toBe(allArp.weeklyArp);
  });

  it('picks unequipped All-ARP% as best when CE then flats beats wearing flats now', () => {
    const { shelving, flux, eye, pn295, chai, owned } =
      allArpPlusFlatsOwned(false);
    const ctx = buildContext(
      makeSnapshot(owned),
      defaultArtifactSettings,
      ceWaitingPersonalState(NOW),
      NOW,
    );
    const allArp = scoreCombo([shelving, flux, eye], ctx);
    const flat = scoreCombo([eye, pn295, chai], ctx);
    expect(flat.weeklyArp).toBeGreaterThan(allArp.weeklyArp);
    expect(scoreBoostThenFlatsSchedule(allArp, flat)).toBeGreaterThan(
      flat.weeklyArp,
    );

    const result = optimize(ctx);
    expect(result.current?.allArpPct ?? 0).toBe(0);
    expect(result.best?.allArpPct ?? 0).toBeGreaterThan(0);
  });

  it('still picks flats when sequenced CE→flats is not better', () => {
    // Tiny CE lump: Twitch flats dominate even after adding All-ARP% on CE.
    const { shelving, flux, eye, pn295, chai, owned } =
      allArpPlusFlatsOwned(true);
    const state = ceWaitingPersonalState(NOW);
    state.communityEvent.milestones = [
      {
        index: 8,
        personalHoursRequired: 9,
        communityHoursRequired: 80_000,
        arpReward: 1,
        rewardLabel: '1 ARP',
        isCommunityUnlocked: true,
        isAwarded: false,
      },
    ];
    state.communityEvent.pendingArp = 1;
    const ctx = buildContext(
      makeSnapshot(owned),
      defaultArtifactSettings,
      state,
      NOW,
    );
    const allArp = scoreCombo([shelving, flux, eye], ctx);
    const flat = scoreCombo([eye, pn295, chai], ctx);
    expect(scoreBoostThenFlatsSchedule(allArp, flat)).toBeLessThanOrEqual(
      flat.weeklyArp,
    );
    const result = optimize(ctx);
    expect(result.best?.allArpPct ?? 0).toBe(0);
  });

  it('keeps equipped All-ARP% when ready BP then Twitch flats beats stripping now', () => {
    const { shelving, flux, eye, pn295, chai, owned } =
      allArpPlusFlatsOwned(true);
    const endsAt = new Date(NOW + 14 * 86_400_000).toISOString();
    const state = {
      capsScrapedAt: isoAt(NOW),
      caps: {
        timeOnSite: 'capped' as const,
        watchTwitch: 'capped' as const,
        dailyCalendar: 'capped' as const,
        dailyQuests: 'capped' as const,
        discordPoll: 'capped' as const,
        steamCommunityEvent: 'unknown' as const,
        steamQuests: 'capped' as const,
      },
      gameVault: [],
      battlePass: {
        url: '/control-center/battle-pass/1',
        scrapedAt: isoAt(NOW),
        readyToClaim: 4,
        readyToClaimArp: 160,
        endsAt,
      },
    };
    const ctx = buildContext(
      makeSnapshot(owned),
      defaultArtifactSettings,
      state,
      NOW,
    );
    const allArp = scoreCombo([shelving, flux, eye], ctx);
    const flat = scoreCombo([eye, pn295, chai], ctx);
    // Flats can still win a single wear on tomorrow Twitch…
    expect(flat.weeklyArp).toBeGreaterThan(0);
    // …but claiming BP under All-ARP% then swapping beats strip-now.
    expect(scoreBoostThenFlatsSchedule(allArp, flat)).toBeGreaterThan(
      flat.weeklyArp,
    );

    const result = optimize(ctx);
    expect(result.best?.allArpPct ?? 0).toBeGreaterThan(0);
  });
});

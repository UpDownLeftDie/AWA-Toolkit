import { describe, expect, it } from 'vitest';

import { ArtifactTier } from '../../src/artifacts/data';
import { buildContext } from '../../src/artifacts/optimizer/context';
import { optimize } from '../../src/artifacts/optimizer/index';
import { scoreCombo } from '../../src/artifacts/optimizer/scoring';
import { defaultArtifactSettings } from '../../src/artifacts/settings';
import { makeArtifact, makeSnapshot } from '../fixtures/artifactFactory';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 12, 5, 20, 0);

describe('optimize best with waiting personal CE ARP', () => {
  it('does not strip equipped All-ARP% for Twitch flats when CE then swap wins', () => {
    const shelving = makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold, {
      equippedPosition: 1,
    });
    const flux = makeArtifact('flux', ArtifactTier.Interstellar, {
      equippedPosition: 2,
    });
    const eye = makeArtifact('bali-arches', ArtifactTier.Interstellar, {
      equippedPosition: 3,
    });
    const pn295 = makeArtifact('pn295', ArtifactTier.Interstellar);
    const chai = makeArtifact('chai-stones', ArtifactTier.Interstellar);
    const owned = [
      shelving,
      flux,
      eye,
      pn295,
      chai,
      makeArtifact('pn295-unstable-battery', ArtifactTier.Interstellar),
    ];
    const state = {
      capsScrapedAt: isoAt(NOW),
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
        scrapedAt: isoAt(NOW),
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
    const ctx = buildContext(
      makeSnapshot(owned),
      defaultArtifactSettings,
      state,
      NOW,
    );
    const allArp = scoreCombo([shelving, flux, eye], ctx);
    const flat = scoreCombo([eye, pn295, chai], ctx);
    // Single-wear flat still looks better…
    expect(flat.weeklyArp).toBeGreaterThan(allArp.weeklyArp);
    // …but optimize must keep All-ARP% for the sequenced CE→Twitch path.
    const result = optimize(ctx);
    expect(result.best?.allArpPct ?? 0).toBeGreaterThan(0);
    expect(result.best?.weeklyArp).toBe(allArp.weeklyArp);
  });
});

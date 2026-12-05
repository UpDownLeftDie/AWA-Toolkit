import { describe, expect, it } from 'vitest';

import {
  isAutoEquipComboSafe,
  isGatherReadyForAutoEquip,
} from '../../src/artifacts/autoEquip';
import { ArtifactTier } from '../../src/artifacts/data';
import type { OptimizerResult, ScoredCombo } from '../../src/artifacts/optimizer';
import { defaultArtifactSettings } from '../../src/artifacts/settings';
import type { GatheredData } from '../../src/artifacts/ui/gather';
import { defaultAchievementSettings } from '../../src/achievements/settings';
import { makeArtifact, makeSnapshot } from '../fixtures/artifactFactory';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 12, 2, 21, 0);

const emptyResult = {
  best: undefined,
  current: undefined,
  alternatives: [],
  activePolicyId: 'lifetimeArp',
  upgrades: [],
  dailySwap: undefined,
  notes: [],
} as OptimizerResult;

function gatheredWith(
  snapshot: ReturnType<typeof makeSnapshot> | undefined,
): GatheredData {
  return {
    snapshot,
    settings: defaultArtifactSettings,
    siteState: {
      capsScrapedAt: isoAt(NOW),
      caps: {
        timeOnSite: 'capped',
        watchTwitch: 'capped',
        dailyCalendar: 'capped',
        dailyQuests: 'capped',
        discordPoll: 'capped',
        steamCommunityEvent: 'unknown',
        steamQuests: 'capped',
      },
      gameVault: [],
    },
    result: emptyResult,
    nowMs: NOW,
    achievements: undefined,
    achievementSettings: defaultAchievementSettings,
    achievementCooldowns: {},
  };
}

function scored(
  artifacts: ReturnType<typeof makeArtifact>[],
  allArpPct = 0,
): ScoredCombo {
  return {
    artifacts,
    weeklyArp: 0,
    monthlyArp: 0,
    totalScore: 0,
    allArpPct,
    steamQuestsFlat: 0,
    watchTwitchFlat: 0,
    dailyCalendarFlat: 0,
    timeOnSiteFlat: 0,
    discordPollFlat: 0,
    marketDiscountPct: 0,
    communityPlaytimePct: 0,
    marketplaceSavingsArp: 0,
    activeSetNames: [],
    breakdown: [],
  } as unknown as ScoredCombo;
}

describe('isGatherReadyForAutoEquip', () => {
  it('rejects missing or empty snapshots (cache miss mid-load)', () => {
    expect(isGatherReadyForAutoEquip(gatheredWith(undefined))).toBe(false);
    expect(
      isGatherReadyForAutoEquip(
        gatheredWith({
          scrapedAt: isoAt(NOW),
          username: 'test',
          fragments: 0,
          artifacts: [],
        }),
      ),
    ).toBe(false);
  });

  it('rejects stale snapshots that still need Showroom hydrate', () => {
    const snapshot = makeSnapshot([
      makeArtifact('bali-arches', ArtifactTier.Interstellar, {
        equippedPosition: 1,
      }),
      makeArtifact('flux', ArtifactTier.Interstellar, {
        equippedPosition: 2,
      }),
      makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold, {
        equippedPosition: 3,
      }),
    ]);
    expect(isGatherReadyForAutoEquip(gatheredWith(snapshot))).toBe(false);
  });
});

describe('isAutoEquipComboSafe', () => {
  const bali = makeArtifact('bali-arches', ArtifactTier.Interstellar);
  const flux = makeArtifact('flux', ArtifactTier.Interstellar);
  const cosmo = makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold);
  const star = makeArtifact('pn295', ArtifactTier.Interstellar);
  const snapshot = makeSnapshot([bali, flux, cosmo, star]);

  it('allows recommended/best when pieces are owned', () => {
    expect(
      isAutoEquipComboSafe(
        'best',
        scored([bali, flux, star]),
        snapshot,
        undefined,
      ),
    ).toBe(true);
  });

  it('rejects All-ARP% targets with 0% boost', () => {
    expect(
      isAutoEquipComboSafe(
        'allArp',
        scored([bali, flux, cosmo], 0),
        snapshot,
        undefined,
      ),
    ).toBe(false);
  });

  it('rejects pieces not in the Showroom snapshot', () => {
    const ghost = makeArtifact('chai-stones', ArtifactTier.Interstellar);
    expect(
      isAutoEquipComboSafe(
        'best',
        scored([bali, flux, ghost]),
        snapshot,
        undefined,
      ),
    ).toBe(false);
  });

  it('allows a flatter best target when that is the optimizer loadout', () => {
    // Lifetime ARP: plan/best may strip All-ARP% when flats win the window.
    const current = scored(
      [
        { ...bali, equippedPosition: 1 },
        { ...flux, equippedPosition: 2 },
        { ...cosmo, equippedPosition: 3 },
      ],
      0.1,
    );
    const flatter = scored([bali, flux, star], 0);
    expect(
      isAutoEquipComboSafe('best', flatter, snapshot, current, {
        ...emptyResult,
        best: flatter,
        current,
      }),
    ).toBe(true);
  });

  it('accepts a valid All-ARP% target from inventory', () => {
    expect(
      isAutoEquipComboSafe(
        'allArp',
        scored([bali, flux, cosmo], 0.1),
        snapshot,
        undefined,
      ),
    ).toBe(true);
  });
});

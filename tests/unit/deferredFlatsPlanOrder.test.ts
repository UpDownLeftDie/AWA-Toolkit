import { describe, expect, it, vi } from 'vitest';

import { ArtifactTier } from '../../src/artifacts/data';
import { buildContext } from '../../src/artifacts/optimizer/context';
import { optimize } from '../../src/artifacts/optimizer/index';
import { defaultArtifactSettings } from '../../src/artifacts/settings';
import { buildActionPlan } from '../../src/artifacts/ui/actionPlan';
import { makeArtifact, makeSnapshot } from '../fixtures/artifactFactory';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 12, 5, 18, 0);

function lockedAllArpWithFreeSlot3(nowMs: number) {
  const shelving = makeArtifact('zorathian-cosmotheque', ArtifactTier.Gold, {
    equippedPosition: 1,
    slotLocked: true,
  });
  const flux = makeArtifact('flux', ArtifactTier.Interstellar, {
    equippedPosition: 2,
    slotLocked: true,
  });
  const eye = makeArtifact('bali-arches', ArtifactTier.Interstellar, {
    equippedPosition: 3,
  });
  const pn295 = makeArtifact('pn295', ArtifactTier.Interstellar);
  const chai = makeArtifact('chai-stones', ArtifactTier.Interstellar);
  const owned = [shelving, flux, eye, pn295, chai];
  const snapshot = makeSnapshot(owned, {
    slotLocks: { 1: true, 2: true },
  });
  const settings = {
    ...defaultArtifactSettings,
    slotCooldowns: ([1, 2] as const).map((position) => ({
      position,
      changedAt: new Date(nowMs - 8 * 3_600_000).toISOString(),
      estimated: true as const,
    })),
  };
  return { owned, snapshot, settings, shelving, flux, eye, pn295, chai };
}

function waitingCeTwitchAvailableState(
  nowMs: number,
  options: { personalHours: number; personalNeed: number } = {
    personalHours: 8,
    personalNeed: 9,
  },
) {
  const need = options.personalNeed;
  const have = options.personalHours;
  return {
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
      remainingMs: 15 * 60_000,
    },
    communityEvent: {
      scrapedAt: isoAt(nowMs),
      url: '/steam/community-event/test',
      title: 'Test',
      isLive: true,
      personalHours: have,
      communityHours: 90_000,
      communityHoursCap: 150_000,
      communityHoursSamples: [],
      communityHoursSource: 'asce' as const,
      milestones: [
        {
          index: 8,
          personalHoursRequired: need,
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

describe('deferred flats schedule in action plan', () => {
  it('orders CE play then flats equip then Twitch — not Watch Twitch now first', () => {
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const { snapshot, settings } = lockedAllArpWithFreeSlot3(NOW);
    const state = waitingCeTwitchAvailableState(NOW);
    const result = optimize(buildContext(snapshot, settings, state, NOW));

    expect(result.best?.allArpPct ?? 0).toBeGreaterThan(0);
    expect(result.deferredFlats).toBeDefined();
    expect(result.deferredFlats!.waitMs).toBeGreaterThan(0);

    const todos = buildActionPlan(result, settings, state, NOW).filter(
      (todo) => todo.kind !== 'caution',
    );
    const ceIdx = todos.findIndex(
      (todo) =>
        /Community Event/i.test(todo.text) &&
        /play|hour/i.test(todo.text) &&
        !/Equip All-ARP%/i.test(todo.text),
    );
    const flatsIdx = todos.findIndex((todo) =>
      /Then equip flats/i.test(todo.text),
    );
    const twitchIdx = todos.findIndex((todo) => /Watch Twitch/i.test(todo.text));

    expect(ceIdx).toBeGreaterThanOrEqual(0);
    expect(flatsIdx).toBeGreaterThanOrEqual(0);
    expect(twitchIdx).toBeGreaterThanOrEqual(0);
    expect(todos[twitchIdx]?.text).not.toMatch(/Watch Twitch now/i);
    expect(todos[twitchIdx]?.urgency?.chain).toBe('after');
    expect(ceIdx).toBeLessThan(flatsIdx);
    expect(flatsIdx).toBeLessThan(twitchIdx);
  });

  it('ranks Watch Twitch before a later deferred Steam equip', () => {
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    const { snapshot, settings } = lockedAllArpWithFreeSlot3(NOW);
    // CE personal already met — All-ARP best may still win on remaining CE
    // scrap lag / BP; add Steam so deferredSteam appears with a long wait.
    const state = {
      ...waitingCeTwitchAvailableState(NOW, {
        personalHours: 9,
        personalNeed: 9,
      }),
      caps: {
        ...waitingCeTwitchAvailableState(NOW).caps,
        steamQuests: 'available' as const,
      },
      steamQuests: {
        scrapedAt: isoAt(NOW),
        quests: [
          {
            name: 'Q1',
            rewardArp: 15,
            status: 'incomplete' as const,
            eligibility: 'eligible' as const,
          },
          {
            name: 'Q2',
            rewardArp: 25,
            status: 'incomplete' as const,
            eligibility: 'eligible' as const,
          },
          {
            name: 'Q3',
            rewardArp: 25,
            status: 'incomplete' as const,
            eligibility: 'eligible' as const,
          },
        ],
      },
    };
    // Own Steam flats so deferredSteam can attach after All-ARP / Twitch flats.
    const withSteam = makeSnapshot(
      [
        ...snapshot.artifacts,
        makeArtifact('pn295-unstable-battery', ArtifactTier.Interstellar),
        makeArtifact('sylphin-fission-blade', ArtifactTier.Interstellar),
      ],
      snapshot.slotLocks ? { slotLocks: snapshot.slotLocks } : {},
    );
    const result = optimize(buildContext(withSteam, settings, state, NOW));
    const todos = buildActionPlan(result, settings, state, NOW).filter(
      (todo) => todo.kind !== 'caution',
    );
    const twitchIdx = todos.findIndex((todo) => /Watch Twitch/i.test(todo.text));
    const steamLaterIdx = todos.findIndex(
      (todo) =>
        /Equip Steam Quests set/i.test(todo.text) ||
        (/Equip in /i.test(todo.text) &&
          /Steam/i.test(
            [...(todo.reasons ?? []).map((reason) => reason.text), todo.loadout ?? ''].join(
              ' ',
            ),
          )),
    );
    expect(twitchIdx).toBeGreaterThanOrEqual(0);
    if (steamLaterIdx >= 0) {
      expect(twitchIdx).toBeLessThan(steamLaterIdx);
    }
  });

  it('keeps Watch Twitch now when CE wait would miss UTC reset', () => {
    vi.stubGlobal('location', { pathname: '/ucf/Giveaway' });
    // 90m to midnight; CE needs 4h — Twitch cannot wait for CE then flats.
    const late = utcAt(2026, 12, 5, 22, 30);
    const { snapshot, settings } = lockedAllArpWithFreeSlot3(late);
    const state = waitingCeTwitchAvailableState(late, {
      personalHours: 5,
      personalNeed: 9,
    });
    const result = optimize(buildContext(snapshot, settings, state, late));
    expect(result.best?.allArpPct ?? 0).toBeGreaterThan(0);
    expect(result.deferredFlats).toBeDefined();

    const todos = buildActionPlan(result, settings, state, late).filter(
      (todo) => todo.kind !== 'caution',
    );
    const twitchIdx = todos.findIndex((todo) => /Watch Twitch/i.test(todo.text));
    expect(twitchIdx).toBeGreaterThanOrEqual(0);
    expect(todos[twitchIdx]?.urgency?.chain).toBe('before');
  });
});

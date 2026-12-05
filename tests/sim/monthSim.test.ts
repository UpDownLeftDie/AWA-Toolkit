import { describe, expect, it } from 'vitest';

import { collectBonuses } from '../../src/artifacts/optimizer/bonuses';
import { endgameHpc, midZorathian } from '../fixtures/personas/index';
import {
  baselineScenario,
  steamWeekOpen,
} from '../fixtures/scenarios/baseline';
import {
  BP_NEEDS_START_ARP,
  battlePassNeedsStartScenario,
} from '../fixtures/scenarios/battlePassNeedsStart';
import {
  CE_PERSONAL_NEED_HOURS,
  CE_PERSONAL_THEN_TWITCH_ARP,
  cePersonalThenTwitchScenario,
} from '../fixtures/scenarios/cePersonalThenTwitch';
import {
  communityOnlyScenario,
  communityTenArpLumpScenario,
} from '../fixtures/scenarios/communityOnly';
import {
  ALL_PERSONAS,
  ALL_SCENARIOS,
  assertNoViolations,
  compareCommunityLumps,
  compareToOracle,
  simulateMonth,
  simulateOracleMonth,
} from './monthSimulator';

function dayCommunityGain(
  sim: ReturnType<typeof simulateMonth>,
  day: number,
): number {
  return (
    (sim.days[day]?.ledger.community ?? 0) -
    (sim.days[day - 1]?.ledger.community ?? 0)
  );
}

describe('month lifetime ARP simulator', () => {
  it('steamWeekOpen pays Steam quest ARP once the lock is worn', () => {
    const guided = simulateMonth(endgameHpc, 'steamWeekOpen', steamWeekOpen);
    const oracle = simulateOracleMonth(
      endgameHpc,
      'steamWeekOpen',
      steamWeekOpen,
    );
    expect(guided.ledger.steam).toBeGreaterThan(0);
    expect(oracle.ledger.steam).toBeGreaterThan(0);
  });

  for (const persona of ALL_PERSONAS) {
    for (const scenario of ALL_SCENARIOS) {
      it(`${persona.id} × ${scenario.id} — invariants + realistic oracle`, () => {
        const sim = simulateMonth(persona, scenario.id, scenario.fn);
        assertNoViolations(sim.violations);

        const { delta, oracleArp, oracleLedger } = compareToOracle(
          sim,
          persona,
          scenario.fn,
        );
        if (oracleArp > 0) {
          expect(
            delta,
            `guided ${sim.lifetimeArp} vs oracle ${oracleArp} (ledger ${JSON.stringify(sim.ledger)} vs ${JSON.stringify(oracleLedger)})`,
          ).toBeGreaterThanOrEqual(-oracleArp * 0.1);
        }
      });
    }
  }

  it('midZorathian community event pays more with All-ARP% on unlock than baseline', () => {
    const baseline = simulateOracleMonth(
      midZorathian,
      'baseline',
      baselineScenario,
    );
    const community = simulateOracleMonth(
      midZorathian,
      'communityOnly',
      communityOnlyScenario,
    );
    expect(community.ledger.community).toBeGreaterThan(0);
    expect(community.lifetimeArp).toBeGreaterThan(baseline.lifetimeArp);
    expect(community.ledger.community).toBeGreaterThanOrEqual(20);
  });

  it('guided path earns community lump ARP when event is live', () => {
    const sim = simulateMonth(
      midZorathian,
      'communityOnly',
      communityOnlyScenario,
    );
    expect(sim.ledger.community).toBeGreaterThan(0);
  });

  it('guided path captures All-ARP% community lumps the oracle would (10 ARP gate)', () => {
    const guided = simulateMonth(
      midZorathian,
      'communityTenArpLump',
      communityTenArpLumpScenario,
    );
    const oracle = simulateOracleMonth(
      midZorathian,
      'communityTenArpLump',
      communityTenArpLumpScenario,
    );
    const lumps = compareCommunityLumps(guided, oracle);

    expect(
      lumps.missedArp,
      `guided missed ${lumps.missedArp} community ARP on days ${lumps.missedDays.map((d) => d.day).join(', ')} (guided ${lumps.guidedCommunity} vs oracle ${lumps.oracleCommunity})`,
    ).toBe(0);
    expect(guided.ledger.community).toBeGreaterThanOrEqual(
      oracle.ledger.community,
    );
  });

  it('keeps All-ARP% for CE personal grind then can wear Twitch flats (known-horizon)', () => {
    const guided = simulateMonth(
      midZorathian,
      'cePersonalThenTwitch',
      cePersonalThenTwitchScenario,
    );
    const oracle = simulateOracleMonth(
      midZorathian,
      'cePersonalThenTwitch',
      cePersonalThenTwitchScenario,
    );
    const lumps = compareCommunityLumps(guided, oracle);

    // Zorathian Renaissance = +10% → 125 * 1.1 = 138
    const boostedMin = Math.round(CE_PERSONAL_THEN_TWITCH_ARP * 1.1);
    expect(guided.ledger.community).toBeGreaterThanOrEqual(boostedMin);
    expect(
      lumps.missedArp,
      `guided missed ${lumps.missedArp} community ARP on days ${lumps.missedDays.map((d) => d.day).join(', ')}`,
    ).toBe(0);

    const awardDay = guided.days.findIndex((_day, index) =>
      dayCommunityGain(guided, index) > 0,
    );
    expect(awardDay).toBeGreaterThanOrEqual(0);
    expect(loadoutPct(guided.days[awardDay]!.equipped)).toBeGreaterThan(0);
    expect(guided.days[awardDay]?.personalHours).toBeGreaterThanOrEqual(
      CE_PERSONAL_NEED_HOURS,
    );

    // Day 0 Twitch was capped while CE paid — later days still earn dailies
    // (Twitch reopens). Not mutually exclusive with the CE boost path.
    expect(awardDay).toBe(0);
    const dailyAfter = guided.ledger.daily - guided.days[0]!.ledger.daily;
    expect(dailyAfter).toBeGreaterThan(0);
  });

  it('Start Battle Pass enrolls before ARP Boosts can claim', () => {
    const guided = simulateMonth(
      midZorathian,
      'battlePassNeedsStart',
      battlePassNeedsStartScenario,
    );
    const oracle = simulateOracleMonth(
      midZorathian,
      'battlePassNeedsStart',
      battlePassNeedsStartScenario,
    );

    const boostedMin = Math.round(BP_NEEDS_START_ARP * 1.1);
    expect(guided.ledger.battlePass).toBeGreaterThanOrEqual(boostedMin);
    expect(oracle.ledger.battlePass).toBeGreaterThanOrEqual(boostedMin);

    const claimDay = guided.days.findIndex(
      (day, index) =>
        (day.ledger.battlePass ?? 0) -
          (guided.days[index - 1]?.ledger.battlePass ?? 0) >
        0,
    );
    expect(claimDay).toBeGreaterThanOrEqual(0);
    expect(loadoutPct(guided.days[claimDay]!.equipped)).toBeGreaterThan(0);
  });
});

function loadoutPct(names: readonly string[]): number {
  const byName = new Map(
    midZorathian.snapshot.artifacts.map((artifact) => [
      artifact.displayName,
      artifact,
    ]),
  );
  return collectBonuses(
    names
      .map((name) => byName.get(name))
      .filter(
        (artifact): artifact is NonNullable<typeof artifact> =>
          artifact !== undefined,
      ),
  ).allArpPct;
}

import type { SiteState } from '../../../src/artifacts/siteState/types';
import { MONTH_START_MS, isoAt } from './shared';
import { baselineScenario } from './baseline';

const BP_END_MS = MONTH_START_MS + 15 * 86_400_000;

/**
New season track not enrolled — Start Battle Pass is required before ARP
boosts count. After the sim enrolls, claimable ARP Boosts appear.
*/
export const BP_NEEDS_START_ARP = 30;

export function battlePassNeedsStartScenario(
  dayOffset: number,
  nowMs: number,
): SiteState {
  const base = baselineScenario(dayOffset, nowMs);
  if (nowMs >= BP_END_MS) {
    return base;
  }
  return {
    ...base,
    battlePass: {
      url: '/control-center/battle-pass/2',
      scrapedAt: isoAt(nowMs),
      needsStart: true,
      startTarget: {
        startPath: '/control-center/battle-pass/2/start',
      },
      // Visible on the track preview; ARP only counts after Start.
      readyToClaim: 31,
      readyToClaimArp: BP_NEEDS_START_ARP,
      endsAt: new Date(BP_END_MS).toISOString(),
    },
  };
}

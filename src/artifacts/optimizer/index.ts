import { battlePassClaimableArp } from '../siteState';
import type { OwnedArtifact } from '../scraper';
import { COOLDOWN_MS } from '../settings';
import {
  comboEquipWaitMs,
  combinationsWithPinned,
  currentLoadout,
  isSameLoadout,
  pinnedEquippedArtifacts,
  resolveNow,
  resolveOwnedList,
} from './context';
import { collectNotes } from './notes';
import {
  allArpEquipWaitMs,
  findBestAllArpCombo,
  findBestCombo,
  findBestMarketDiscountCombo,
  findMonthlyMetaCombo,
  hasAllArpEffect,
  hasInventoryAllArp,
  resolveDeferredAllArp,
  resolveDeferredFlats,
  resolveDeferredSteam,
  resolvePreloadNextUtcDayBest,
  shouldDeferBattlePassForContext,
  suggestDailySwap,
  suggestUpgrades,
} from './search';
import {
  resolveActivePolicy,
  selectBestUnderPolicy,
} from './policies';
import {
  isAllArpLockWorthBattlePassBoost,
  scoreCombo,
} from './scoring';
import type { OptimizerContext, OptimizerResult, ScoredCombo } from './types';

/**
When the recommended set is non-All-ARP%, the plan wears that first then
All-ARP% after +24h — match that start time for the worth check.
*/
function dedicatedBattlePassAllArpWaitMs(
  owned: OwnedArtifact[],
  context: OptimizerContext,
  best: ScoredCombo | undefined,
  allArpArtifacts: OwnedArtifact[],
  nowMs: number,
): number {
  const directWait =
    allArpEquipWaitMs(
      owned,
      context.settings,
      context.snapshot.slotLocks,
      nowMs,
    ) ?? 0;
  if (
    !best ||
    best.allArpPct > 0 ||
    isSameLoadout(best.artifacts, allArpArtifacts)
  ) {
    return directWait;
  }
  return (
    comboEquipWaitMs(
      best.artifacts,
      owned,
      context.settings,
      context.snapshot.slotLocks,
      nowMs,
    ) + COOLDOWN_MS
  );
}

/**
Dedicated 24h All-ARP% lock for ready BP boosts — false when piggyback exists
or lifetime ARP net is not strictly positive (fewer switches on ties).

Lock cost is the full wear-window ARP of All-ARP% vs the best flat set (not
only forced midnights). With dailies capped, flats can still beat All-ARP%
on calendar/quest value in-window — that must count.
*/
function isDedicatedBattlePassAllArpWorthIt(
  owned: OwnedArtifact[],
  context: OptimizerContext,
  best: ScoredCombo | undefined,
  allArpLoadout: ScoredCombo | undefined,
  hasPiggybackAllArp: boolean,
  nowMs: number,
): boolean {
  const readyBoosts = battlePassClaimableArp(context.siteState.battlePass);
  const artifacts = allArpLoadout?.artifacts;
  const allArpPct = allArpLoadout?.allArpPct ?? 0;
  if (!artifacts || allArpPct <= 0 || readyBoosts <= 0) {
    return false;
  }
  if (hasPiggybackAllArp) {
    return false;
  }
  const waitMs = dedicatedBattlePassAllArpWaitMs(
    owned,
    context,
    best,
    artifacts,
    nowMs,
  );
  const flatArtifacts =
    best && best.allArpPct <= 0 ? best.artifacts : undefined;
  // While deferring, scoreCombo excludes BP claims — so window delta is
  // activities only; boost extra is added in isAllArpLockWorthBattlePassBoost.
  const allArpWindow = scoreCombo(artifacts, context, waitMs).weeklyArp;
  const flatWindow = flatArtifacts
    ? scoreCombo(flatArtifacts, context, waitMs).weeklyArp
    : allArpWindow;
  const lockNetVsFlat = allArpWindow - flatWindow;
  return isAllArpLockWorthBattlePassBoost(
    allArpPct,
    readyBoosts,
    lockNetVsFlat,
  );
}

function withPreloadNextUtcDay(
  result: OptimizerResult,
  preloaded: ScoredCombo | undefined,
): OptimizerResult {
  const best = result.best;
  if (
    !preloaded ||
    !best ||
    !isSameLoadout(best.artifacts, preloaded.artifacts)
  ) {
    return result;
  }
  result.preloadNextUtcDay = true;
  if (!result.dailySwap) {
    return result;
  }
  result.dailySwap = {
    ...result.dailySwap,
    reason: `Swap ${result.dailySwap.unequip.displayName} → ${result.dailySwap.equip.displayName} now so the 24h lock is already running at 00:00 UTC`,
  };
  return result;
}

export function optimize(context: OptimizerContext): OptimizerResult {
  const owned = resolveOwnedList(context);

  if (owned.length === 0) {
    return {
      best: undefined,
      current: undefined,
      alternatives: [],
      activePolicyId: 'lifetimeArp',
      upgrades: [],
      dailySwap: undefined,
      notes: [
        'No owned artifacts known yet — inventory could not be loaded automatically. Open the optimizer again in a moment, or expand Advanced / manual overrides.',
      ],
      hasAllArpOwned: false,
      hasAllArpEquipped: false,
    };
  }

  const fragments =
    context.settings.manualFragments ?? context.snapshot.fragments;
  const upgrades = suggestUpgrades(owned, fragments);
  const arpBest = findBestCombo(owned, context);
  const equipped = currentLoadout(owned);
  const current =
    equipped.length > 0 ? scoreCombo(equipped, context) : undefined;
  const preloaded = resolvePreloadNextUtcDayBest(owned, context, arpBest);
  const allArpLoadout = findBestAllArpCombo(owned, context);
  const discountCombo = findBestMarketDiscountCombo(owned, context);
  const now = resolveNow(context);
  const policy = resolveActivePolicy(context.settings, context.siteState, now);
  const guarded = selectBestUnderPolicy(
    policy,
    preloaded ?? arpBest,
    current,
    discountCombo,
    context,
    now,
  );
  const best = guarded.best;
  const monthlyMetaLoadout = findMonthlyMetaCombo(owned, context);

  const alternatives: ScoredCombo[] = [];
  if (owned.length >= 3) {
    const pinned = pinnedEquippedArtifacts(
      owned,
      context.settings,
      context.siteState,
      context.snapshot.slotLocks,
    );
    const scored = combinationsWithPinned(owned, 3, pinned)
      .map((combo) => scoreCombo(combo, context))
      .toSorted((left, right) => right.weeklyArp - left.weeklyArp);
    alternatives.push(...scored.slice(0, 5));
  }
  const marketDiscountLoadout = guarded.marketDiscountLoadout;
  if (
    marketDiscountLoadout &&
    alternatives.every(
      (combo) =>
        !isSameLoadout(combo.artifacts, marketDiscountLoadout.artifacts),
    )
  ) {
    alternatives.push(marketDiscountLoadout);
  }

  const deferredAllArp = resolveDeferredAllArp(owned, context);
  const deferredFlats = resolveDeferredFlats(owned, context, best);
  const deferredSteam = resolveDeferredSteam(owned, context, best);
  const shouldDeferBattlePassClaims = shouldDeferBattlePassForContext(context);
  const notes = collectNotes(owned, equipped, best, context, discountCombo);

  const result: OptimizerResult = {
    best,
    current,
    alternatives,
    activePolicyId: policy.id,
    upgrades,
    dailySwap: best ? suggestDailySwap(best, current) : undefined,
    notes,
    hasAllArpOwned: hasInventoryAllArp(owned),
    hasAllArpEquipped: hasAllArpEffect(equipped),
    deferBattlePassClaims: shouldDeferBattlePassClaims,
  };
  attachOptionalOptimizeFields(result, {
    owned,
    context,
    best,
    allArpLoadout,
    deferredAllArp,
    deferredFlats,
    deferredSteam,
    marketDiscountLoadout,
    monthlyMetaLoadout,
    vaultDiscount: guarded.vaultDiscount,
    marketplaceDiscountPriority: guarded.marketplaceDiscountPriority,
    nowMs: now,
  });
  return withPreloadNextUtcDay(result, preloaded);
}

function attachOptionalOptimizeFields(
  result: OptimizerResult,
  options: {
    owned: OwnedArtifact[];
    context: OptimizerContext;
    best: ScoredCombo | undefined;
    allArpLoadout: ScoredCombo | undefined;
    deferredAllArp: OptimizerResult['deferredAllArp'];
    deferredFlats: OptimizerResult['deferredFlats'];
    deferredSteam: OptimizerResult['deferredSteam'];
    marketDiscountLoadout: ScoredCombo | undefined;
    monthlyMetaLoadout: ScoredCombo | undefined;
    vaultDiscount: OptimizerResult['vaultDiscount'];
    marketplaceDiscountPriority: OptimizerResult['marketplaceDiscountPriority'];
    nowMs: number;
  },
): void {
  if (
    isDedicatedBattlePassAllArpWorthIt(
      options.owned,
      options.context,
      options.best,
      options.allArpLoadout,
      options.deferredAllArp !== undefined,
      options.nowMs,
    )
  ) {
    result.worthDedicatedAllArpForBattlePass = true;
  }
  if (options.context.snapshot.slotLocks) {
    result.slotLocks = options.context.snapshot.slotLocks;
  }
  if (options.allArpLoadout) {
    result.allArpLoadout = options.allArpLoadout;
  }
  if (options.deferredAllArp) {
    result.deferredAllArp = options.deferredAllArp;
  }
  if (options.deferredFlats) {
    result.deferredFlats = options.deferredFlats;
  }
  if (options.deferredSteam) {
    result.deferredSteam = options.deferredSteam;
  }
  if (options.marketDiscountLoadout) {
    result.marketDiscountLoadout = options.marketDiscountLoadout;
  }
  if (options.monthlyMetaLoadout) {
    result.monthlyMetaLoadout = options.monthlyMetaLoadout;
  }
  if (options.vaultDiscount) {
    result.vaultDiscount = options.vaultDiscount;
  }
  if (options.marketplaceDiscountPriority) {
    result.marketplaceDiscountPriority = options.marketplaceDiscountPriority;
  }
}

export type { ArtifactPriorityPolicy } from './policies';
export { resolveActivePolicy } from './policies';
export type { ActivityLoadoutStats } from './bonuses';
export { activityStatsForArtifacts } from './bonuses';
export {
  buildContext,
  canCompleteInWearWindow,
  canCompleteOutsideWearWindow,
  completableUtcDayStarts,
  isResetInWearWindow,
  msUntilNextSteamQuestWeek,
  resolveNow,
  UTC_DAILY_END_BUFFER_MS,
} from './context';
export { describeArtifact } from './notes';
export {
  hasMarketDiscountArtifacts,
  hasMarketDiscount,
  VAULT_PRIORITY_DISCOUNT_PCT,
} from './search';
export {
  lockWindowArpLossLines,
  pickHighestWeeklyArpCombo,
  scoreCombo,
} from './scoring';
export type {
  ArpLossLine,
  BreakdownLine,
  OptimizerContext,
  OptimizerResult,
  ScoredCombo,
  UpgradeSuggestion,
} from './types';

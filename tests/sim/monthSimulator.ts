import { BASE_ACTIVITY } from '../../src/artifacts/data';
import { collectBonuses } from '../../src/artifacts/optimizer/bonuses';
import {
  buildContext,
  comboEquipWaitMs,
  currentLoadout,
  isSameLoadout,
  msUntilNextSteamQuestWeek,
  resolveOwnedList,
} from '../../src/artifacts/optimizer/context';
import { optimize } from '../../src/artifacts/optimizer/index';
import type { OptimizerResult } from '../../src/artifacts/optimizer/types';
import type {
  ArtifactSnapshot,
  OwnedArtifact,
} from '../../src/artifacts/scraper';
import {
  COOLDOWN_MS,
  defaultArtifactSettings,
  type ArtifactOptimizerSettings,
  type ArtifactSlotPosition,
} from '../../src/artifacts/settings';
import {
  battlePassClaimableArp,
  breakDownCommunityEventPending,
  computePendingCommunityEventArp,
  isActivityAvailable,
  isActivityPending,
  isCommunityGateMet,
  isPersonalHoursMet,
  resolveCommunityEventPlayPlan,
  scrapedRemainingSteamQuestRewards,
  type SiteState,
} from '../../src/artifacts/siteState';
import {
  communityEventPersonalNeedMs,
  estimateCommunityUnlockAt,
  nextCommunityUnlockTarget,
} from '../../src/artifacts/siteState/communityEvent';
import type { ActivityKey } from '../../src/artifacts/siteState/types';
import {
  buildActionPlan,
  type ActionTodo,
} from '../../src/artifacts/ui/actionPlan';
import { MS_PER_HOUR } from '../../src/core/time';
import { runOptimizerAudit } from '../audit/invariants';
import type { PersonaFixture } from '../fixtures/artifactFactory';

import { MONTH_START_MS } from '../fixtures/scenarios/shared';

const MS_PER_DAY = 86_400_000;
/** Max personal CE hours advanced per sim day when the plan allows grinding. */
const PERSONAL_PLAY_HOURS_PER_DAY = 24;
export const SIM_DAYS = 30;

export interface ArpLedger {
  daily: number;
  community: number;
  battlePass: number;
  steam: number;
}

export interface SimDayResult {
  day: number;
  nowMs: number;
  lifetimeArp: number;
  ledger: ArpLedger;
  equipped: readonly string[];
  personalHours?: number;
  violations: ReturnType<typeof runOptimizerAudit>['violations'];
}

export interface MonthSimResult {
  personaId: string;
  scenarioId: string;
  days: SimDayResult[];
  lifetimeArp: number;
  ledger: ArpLedger;
  violations: ReturnType<typeof runOptimizerAudit>['violations'];
}

interface LifetimeSimState {
  snapshot: ArtifactSnapshot;
  settings: ArtifactOptimizerSettings;
  lifetimeArp: number;
  ledger: ArpLedger;
  bpClaimed: boolean;
  /** False until Start Battle Pass when the scenario stamps `needsStart`. */
  bpStarted: boolean;
  /** Overlay personal CE hours; seeded from the first live event scrape. */
  personalHours?: number;
  /** Milestone indices already paid out in this run. */
  communityAwarded: Set<number>;
  /** Steam week ids (Monday 00:00 UTC date) already paid. */
  steamWeeksAwarded: Set<string>;
}

type SimDecision = {
  equipLoadout?: readonly string[];
  claimBattlePass?: boolean;
  startBattlePass?: boolean;
};

type SimStrategy = (
  result: OptimizerResult,
  todos: ActionTodo[],
  context: ReturnType<typeof buildContext>,
  state: LifetimeSimState,
  nowMs: number,
) => SimDecision;

function cloneArtifacts(artifacts: OwnedArtifact[]): OwnedArtifact[] {
  return artifacts.map((artifact) => ({ ...artifact }));
}

function equippedAllArpPct(snapshot: ArtifactSnapshot): number {
  const loadout = snapshot.artifacts.filter(
    (artifact) => artifact.equippedPosition !== undefined,
  );
  return collectBonuses(loadout).allArpPct;
}

function applyEquipLoadout(
  snapshot: ArtifactSnapshot,
  loadoutNames: readonly string[],
  nowMs: number,
  settings: ArtifactOptimizerSettings,
): {
  snapshot: ArtifactSnapshot;
  changedSlots: ArtifactSlotPosition[];
} {
  const nameSet = new Set(loadoutNames);
  const artifacts = cloneArtifacts(snapshot.artifacts);
  const previous = new Map<number, ArtifactSlotPosition | undefined>();
  for (const artifact of artifacts) {
    previous.set(artifact.instanceId, artifact.equippedPosition);
    delete artifact.equippedPosition;
    delete artifact.slotLocked;
  }
  let position = 1 as ArtifactSlotPosition;
  for (const artifact of artifacts) {
    if (nameSet.has(artifact.displayName)) {
      artifact.equippedPosition = position;
      position = (position + 1) as ArtifactSlotPosition;
    }
  }
  const changedSlots: ArtifactSlotPosition[] = [];
  for (const artifact of artifacts) {
    const before = previous.get(artifact.instanceId);
    const after = artifact.equippedPosition;
    if (before !== after && after !== undefined) {
      changedSlots.push(after);
    }
    if (before !== undefined && before !== after) {
      changedSlots.push(before);
    }
  }
  const uniqueSlots = [...new Set(changedSlots)];
  for (const slot of uniqueSlots) {
    settings.slotCooldowns.push({
      position: slot,
      changedAt: new Date(nowMs).toISOString(),
      estimated: true,
    });
  }
  return {
    snapshot: { ...snapshot, artifacts },
    changedSlots: uniqueSlots,
  };
}

function canEquipNow(
  loadout: OwnedArtifact[],
  snapshot: ArtifactSnapshot,
  settings: ArtifactOptimizerSettings,
  nowMs: number,
): boolean {
  const owned = snapshot.artifacts;
  const waitMs = comboEquipWaitMs(
    loadout,
    owned,
    settings,
    snapshot.slotLocks,
    nowMs,
  );
  return waitMs === 0;
}

function loadoutNames(artifacts: OwnedArtifact[]): string[] {
  return artifacts.map((artifact) => artifact.displayName);
}

/** Action-plan equip step loadout (dedicated field or headline suffix). */
function resolveEquipLoadout(todo: ActionTodo): string | undefined {
  if (todo.loadout) {
    return todo.loadout;
  }
  const match = /^.+ - (.+)$/.exec(todo.text);
  return match?.[1];
}

function earnDailyArp(
  snapshot: ArtifactSnapshot,
  siteState: SiteState,
  settings: ArtifactOptimizerSettings,
  nowMs: number,
): number {
  const loadout = currentLoadout(snapshot.artifacts);
  if (loadout.length === 0) {
    return 0;
  }
  const bonuses = collectBonuses(loadout);
  const mult = 1 + bonuses.allArpPct;
  let total = 0;
  const add = (key: ActivityKey, basePerDay: number, flat: number): void => {
    const act = settings.activities[key];
    if (!act?.enabled || !isActivityAvailable(siteState.caps, key)) {
      return;
    }
    total += Math.round((basePerDay + flat) * mult * act.frequency);
  };
  add('watchTwitch', BASE_ACTIVITY.watchTwitchBasePerDay, bonuses.watchTwitch);
  add('timeOnSite', BASE_ACTIVITY.timeOnSiteBasePerDay, bonuses.timeOnSite);
  add(
    'dailyCalendar',
    BASE_ACTIVITY.dailyCalendarBasePerDay,
    bonuses.dailyCalendar,
  );
  if (
    settings.activities.dailyQuests?.enabled &&
    isActivityAvailable(siteState.caps, 'dailyQuests')
  ) {
    const day = new Date(nowMs).getUTCDay();
    const weekend = day === 0 || day === 6 ? BASE_ACTIVITY.weekendQuestBase : 0;
    total += Math.round(
      (BASE_ACTIVITY.dailyQuestBase + weekend) *
        mult *
        (settings.activities.dailyQuests.frequency ?? 1),
    );
  }
  return total;
}

function steamWeekId(nowMs: number): string {
  const untilNext = msUntilNextSteamQuestWeek(nowMs);
  const startMs = nowMs + untilNext - 7 * MS_PER_DAY;
  return new Date(startMs).toISOString().slice(0, 10);
}

function siteStateWithSteamCapped(siteState: SiteState): SiteState {
  return {
    ...siteState,
    caps: { ...siteState.caps, steamQuests: 'capped' },
  };
}

function bindScenarioSteamCaps(
  scenario: (dayOffset: number, nowMs: number) => SiteState,
  awarded: Set<string>,
): (dayOffset: number, nowMs: number) => SiteState {
  return (dayOffset, nowMs) => {
    const raw = scenario(dayOffset, nowMs);
    return awarded.has(steamWeekId(nowMs))
      ? siteStateWithSteamCapped(raw)
      : raw;
  };
}

/**
Apply sim-owned personal hours, CE awards already paid, and Battle Pass
enrollment onto a fixture tick.
*/
function applySimOverlays(
  siteState: SiteState,
  state: LifetimeSimState,
): SiteState {
  let next = siteState;
  const event = siteState.communityEvent;
  if (event?.isLive) {
    if (state.personalHours === undefined) {
      state.personalHours = event.personalHours;
    }
    const personalHours = state.personalHours;
    const milestones = event.milestones.map((milestone) =>
      state.communityAwarded.has(milestone.index)
        ? { ...milestone, isAwarded: true }
        : milestone,
    );
    const awardedArp = milestones
      .filter((milestone) => milestone.isAwarded)
      .reduce((sum, milestone) => sum + milestone.arpReward, 0);
    next = {
      ...next,
      communityEvent: {
        ...event,
        personalHours,
        milestones,
        awardedArp,
        pendingArp: computePendingCommunityEventArp(
          personalHours,
          milestones,
          event.communityHours,
        ),
      },
    };
  }
  const battlePass = next.battlePass;
  if (battlePass?.needsStart === true) {
    if (state.bpStarted) {
      const { needsStart: _needsStart, startTarget: _start, ...rest } =
        battlePass;
      next = { ...next, battlePass: { ...rest } };
    }
  } else if (battlePass && !state.bpStarted) {
    // Scenario never needed Start — treat as already enrolled.
    state.bpStarted = true;
  }
  return next;
}

function oracleFlatArtifacts(
  result: OptimizerResult,
): OwnedArtifact[] | undefined {
  if (result.best?.allArpPct === 0) {
    return [...result.best.artifacts];
  }
  return (
    result.alternatives.find((combo) => combo.allArpPct === 0)?.artifacts ??
    result.current?.artifacts
  );
}

function comboHasSteamBonus(
  artifacts: readonly OwnedArtifact[] | undefined,
): boolean {
  return (
    artifacts !== undefined && collectBonuses([...artifacts]).steamQuests > 0
  );
}

function isImmediateEquip(todo: ActionTodo): boolean {
  return todo.urgency?.chain === 'equip' && (todo.urgency.readyAtMs ?? 0) === 0;
}

function isReadyEquipCombo(
  todo: ActionTodo,
  combo: 'allArp' | 'best',
): boolean {
  return (
    todo.equipCombo === combo &&
    (todo.urgency?.readyAtMs ?? 0) <= 0 &&
    todo.urgency?.chain === 'equip'
  );
}

/** Prefer equipCombo; fall back to All-ARP% copy for older plan shapes. */
function isAllArpEquipTodo(todo: ActionTodo): boolean {
  if (isReadyEquipCombo(todo, 'allArp')) {
    return true;
  }
  return isImmediateEquip(todo) && /all-arp/i.test(todo.text);
}

/**
True when stripping All-ARP% for a flatter "best" would leave community-unlocked
personal CE ARP unboosted — keep the boost on until that grind/claim finishes.
*/
function shouldHoldAllArpForWaitingPersonal(
  siteState: SiteState,
  current: OptimizerResult['current'],
  best: OptimizerResult['best'],
): boolean {
  const currentPct = current?.allArpPct ?? 0;
  const bestPct = best?.allArpPct ?? 0;
  if (!(currentPct > 0 && bestPct < currentPct)) {
    return false;
  }
  const event = siteState.communityEvent;
  if (!event?.isLive) {
    return false;
  }
  return breakDownCommunityEventPending(event).waitingPersonalArp > 0;
}

function awardSteamQuests(
  state: LifetimeSimState,
  siteState: SiteState,
  nowMs: number,
): number {
  const weekId = steamWeekId(nowMs);
  if (state.steamWeeksAwarded.has(weekId)) {
    return 0;
  }
  const act = state.settings.activities.steamQuests;
  if (!act?.enabled || !isActivityPending(siteState.caps, 'steamQuests')) {
    return 0;
  }
  const remaining = scrapedRemainingSteamQuestRewards(siteState);
  if (!remaining || remaining.length === 0) {
    return 0;
  }
  const loadout = currentLoadout(state.snapshot.artifacts);
  if (loadout.length === 0) {
    return 0;
  }
  const bonuses = collectBonuses(loadout);
  if (bonuses.steamQuests <= 0) {
    return 0;
  }
  const arp = Math.round(
    (remaining.reduce((sum, base) => sum + base, 0) +
      bonuses.steamQuests * remaining.length) *
      (1 + bonuses.allArpPct) *
      (act.frequency ?? 1),
  );
  state.steamWeeksAwarded.add(weekId);
  return arp;
}

function awardCommunityMilestones(
  state: LifetimeSimState,
  siteState: SiteState,
): number {
  const event = siteState.communityEvent;
  if (!event?.isLive) {
    return 0;
  }
  const allArpPct = equippedAllArpPct(state.snapshot);
  let earned = 0;
  for (const milestone of event.milestones) {
    if (
      milestone.arpReward <= 0 ||
      state.communityAwarded.has(milestone.index) ||
      milestone.isAwarded
    ) {
      continue;
    }
    if (
      !isPersonalHoursMet(milestone, event.personalHours) ||
      !isCommunityGateMet(milestone, event.communityHours)
    ) {
      continue;
    }
    earned += Math.round(milestone.arpReward * (1 + allArpPct));
    state.communityAwarded.add(milestone.index);
  }
  return earned;
}

function awardBattlePass(
  state: LifetimeSimState,
  siteState: SiteState,
): number {
  if (state.bpClaimed || !state.bpStarted) {
    return 0;
  }
  if (siteState.battlePass?.needsStart === true) {
    return 0;
  }
  const base = battlePassClaimableArp(siteState.battlePass);
  if (base <= 0) {
    return 0;
  }
  const allArpPct = equippedAllArpPct(state.snapshot);
  state.bpClaimed = true;
  return Math.round(base * (1 + allArpPct));
}

/**
Advance personal CE hours when grinding is allowed (All-ARP% on, or plan does
not hold play). Caps at 24h / tick and the next personal gate.
*/
function advancePersonalHours(
  state: LifetimeSimState,
  siteState: SiteState,
  result: OptimizerResult,
  nowMs: number,
): SiteState {
  const event = siteState.communityEvent;
  if (!event?.isLive || state.personalHours === undefined) {
    return siteState;
  }
  const needMs = communityEventPersonalNeedMs(event);
  if (needMs <= 0) {
    return siteState;
  }
  const hasAllArpEquipped = equippedAllArpPct(state.snapshot) > 0;
  const playPlan = resolveCommunityEventPlayPlan(event, {
    allArpWaitMs: 0,
    hasAllArpInventory: result.hasAllArpOwned === true,
    hasAllArpEquipped,
    nowMs,
  });
  if (playPlan.shouldHoldPlayForAllArp && !hasAllArpEquipped) {
    return siteState;
  }
  const addHours = Math.min(
    PERSONAL_PLAY_HOURS_PER_DAY,
    Math.ceil(needMs / MS_PER_HOUR),
  );
  if (addHours <= 0) {
    return siteState;
  }
  state.personalHours += addHours;
  return applySimOverlays(
    { ...siteState, communityEvent: { ...event } },
    state,
  );
}

function artifactsForTodo(
  preferred: OwnedArtifact[] | undefined,
  todo: ActionTodo,
): readonly string[] | undefined {
  if (preferred?.length === 3) {
    return loadoutNames(preferred);
  }
  const names = resolveEquipLoadout(todo)
    ?.split(/\s*\+\s*/)
    .map((name) => name.trim());
  return names && names.length > 0 ? names : undefined;
}

/** Follow buildActionPlan — respects cooldowns via readyAtMs on equip steps. */
const guidedStrategy: SimStrategy = (result, todos, context) => {
  const allArpTodo = todos.find(isAllArpEquipTodo);
  const bestTodo = todos.find((todo) => isReadyEquipCombo(todo, 'best'));
  const dailyTodo =
    bestTodo ??
    todos.find(
      (todo) => isImmediateEquip(todo) && resolveEquipLoadout(todo),
    );
  const claimTodo = todos.some(
    (todo) =>
      todo.claimBattlePass === true && todo.claimBattlePassSkipArp !== true,
  );
  const startTodo = todos.some((todo) => todo.startBattlePass === true);
  const decision: SimDecision = {};

  if (startTodo) {
    decision.startBattlePass = true;
  }

  const holdAllArp = shouldHoldAllArpForWaitingPersonal(
    context.siteState,
    result.current,
    result.best,
  );

  if (allArpTodo) {
    const names = artifactsForTodo(
      result.allArpLoadout?.artifacts ??
        result.deferredAllArp?.artifacts ??
        (result.best?.allArpPct && result.best.allArpPct > 0
          ? result.best.artifacts
          : undefined),
      allArpTodo,
    );
    if (names) {
      decision.equipLoadout = names;
    }
  } else if (dailyTodo && !holdAllArp) {
    const steamLock = comboHasSteamBonus(result.best?.artifacts);
    const preferred = steamLock
      ? oracleFlatArtifacts(result)
      : result.best?.artifacts;
    const names = artifactsForTodo(preferred, dailyTodo);
    if (names) {
      decision.equipLoadout = names;
    }
  }
  if (claimTodo) {
    decision.claimBattlePass = true;
  }
  return decision;
};

/**
Reference lifetime-ARP player: known-horizon boost lumps (CE personal / BP),
real 24h cooldowns, then flat dailies.
*/
const oracleStrategy: SimStrategy = (result, _todos, context, state, nowMs) => {
  const owned = resolveOwnedList(context);
  const equipped = currentLoadout(owned);
  const decision: SimDecision = {};

  if (context.siteState.battlePass?.needsStart === true && !state.bpStarted) {
    decision.startBattlePass = true;
  }

  let wantAllArp = false;

  const event = context.siteState.communityEvent;
  if (event?.isLive) {
    const pending = breakDownCommunityEventPending(event);
    if (pending.waitingPersonalArp > 0) {
      wantAllArp = true;
    }
    const target = nextCommunityUnlockTarget(event);
    if (target !== undefined) {
      const eta = estimateCommunityUnlockAt(event, target, nowMs);
      if (eta !== undefined && eta.etaMs <= COOLDOWN_MS) {
        wantAllArp = true;
      }
    }
  }

  if ((result.best?.allArpPct ?? 0) > 0) {
    wantAllArp = true;
  }

  if (result.deferredAllArp) {
    wantAllArp = true;
  }

  const bpBase = battlePassClaimableArp(context.siteState.battlePass);
  const bpClaimable =
    bpBase > 0 &&
    state.bpStarted &&
    !state.bpClaimed &&
    context.siteState.battlePass?.needsStart !== true &&
    result.deferBattlePassClaims !== true;
  if (bpClaimable) {
    wantAllArp = true;
  }

  if (wantAllArp) {
    const allArpArtifacts =
      (result.best?.allArpPct ?? 0) > 0
        ? result.best?.artifacts
        : (result.allArpLoadout?.artifacts ??
          result.deferredAllArp?.artifacts);
    if (
      allArpArtifacts &&
      canEquipNow(allArpArtifacts, state.snapshot, state.settings, nowMs) &&
      !isSameLoadout(allArpArtifacts, equipped)
    ) {
      decision.equipLoadout = loadoutNames(allArpArtifacts);
      // BP claim only after this equip lands (run loop checks All-ARP%).
      if (bpClaimable) {
        decision.claimBattlePass = true;
      }
      return decision;
    }
    if (bpClaimable && equippedAllArpPct(state.snapshot) > 0) {
      decision.claimBattlePass = true;
    }
    // Stay on All-ARP% when already wearing it — do not strip for flats.
    if (equippedAllArpPct(state.snapshot) > 0) {
      return decision;
    }
  }

  const flatBest =
    result.best?.allArpPct === 0
      ? result.best.artifacts
      : (result.alternatives.find((combo) => combo.allArpPct === 0)
          ?.artifacts ?? result.current?.artifacts);
  if (
    flatBest &&
    canEquipNow(flatBest, state.snapshot, state.settings, nowMs) &&
    !isSameLoadout(flatBest, equipped)
  ) {
    decision.equipLoadout = loadoutNames(flatBest);
  }

  // Unboosted BP only when All-ARP% is not owned / not worth dedicating.
  if (
    bpClaimable &&
    equippedAllArpPct(state.snapshot) === 0 &&
    result.hasAllArpOwned !== true
  ) {
    decision.claimBattlePass = true;
  }

  return decision;
};

function runLifetimeSim(
  persona: PersonaFixture,
  scenarioId: string,
  scenario: (dayOffset: number, nowMs: number) => SiteState,
  strategy: SimStrategy,
  collectViolations: boolean,
): MonthSimResult {
  const state: LifetimeSimState = {
    snapshot: structuredClone(persona.snapshot),
    settings: structuredClone(defaultArtifactSettings),
    lifetimeArp: 0,
    ledger: { daily: 0, community: 0, battlePass: 0, steam: 0 },
    bpClaimed: false,
    bpStarted: false,
    communityAwarded: new Set(),
    steamWeeksAwarded: new Set(),
  };
  const days: SimDayResult[] = [];
  const allViolations: ReturnType<typeof runOptimizerAudit>['violations'] = [];

  for (let day = 0; day < SIM_DAYS; day += 1) {
    const nowMs = MONTH_START_MS + day * MS_PER_DAY + 8 * 3_600_000;
    const boundScenario = bindScenarioSteamCaps(
      scenario,
      state.steamWeeksAwarded,
    );
    const rawSiteState = boundScenario(day, nowMs);
    let siteState = applySimOverlays(rawSiteState, state);
    const personaState: PersonaFixture = {
      ...persona,
      snapshot: state.snapshot,
    };

    let violations: ReturnType<typeof runOptimizerAudit>['violations'] = [];
    let result: OptimizerResult;
    let todos: ActionTodo[] = [];

    const auditThisTick =
      collectViolations && !state.steamWeeksAwarded.has(steamWeekId(nowMs));
    if (auditThisTick) {
      const audit = runOptimizerAudit(
        personaState,
        scenarioId,
        (offset, ms) => applySimOverlays(boundScenario(offset, ms), state),
        nowMs,
        state.settings,
      );
      result = audit.result;
      todos = audit.todos;
      violations = audit.violations;
      allViolations.push(...violations);
    } else {
      const context = buildContext(
        state.snapshot,
        state.settings,
        siteState,
        nowMs,
      );
      result = optimize(context);
      todos = buildActionPlan(result, state.settings, siteState, nowMs);
    }

    const context = buildContext(
      state.snapshot,
      state.settings,
      siteState,
      nowMs,
    );
    const { equipLoadout, claimBattlePass, startBattlePass } = strategy(
      result,
      todos,
      context,
      state,
      nowMs,
    );

    if (startBattlePass === true) {
      state.bpStarted = true;
      siteState = applySimOverlays(rawSiteState, state);
    }

    if (equipLoadout && equipLoadout.length > 0) {
      const owned = resolveOwnedList(context);
      const target = owned.filter((artifact) =>
        equipLoadout.includes(artifact.displayName),
      );
      if (
        target.length === 3 &&
        canEquipNow(target, state.snapshot, state.settings, nowMs)
      ) {
        state.snapshot = applyEquipLoadout(
          state.snapshot,
          equipLoadout,
          nowMs,
          state.settings,
        ).snapshot;
      }
    }

    siteState = advancePersonalHours(state, siteState, result, nowMs);

    const daily = earnDailyArp(
      state.snapshot,
      siteState,
      state.settings,
      nowMs,
    );
    const steam = awardSteamQuests(state, siteState, nowMs);
    const community = awardCommunityMilestones(state, siteState);
    const allArpPct = equippedAllArpPct(state.snapshot);
    // Never claim ARP Boosts unboosted when All-ARP% is owned but not on.
    const shouldClaimBp =
      !state.bpClaimed &&
      state.bpStarted &&
      siteState.battlePass?.needsStart !== true &&
      battlePassClaimableArp(siteState.battlePass) > 0 &&
      result.deferBattlePassClaims !== true &&
      ((claimBattlePass === true &&
        (allArpPct > 0 || result.hasAllArpOwned !== true)) ||
        (allArpPct > 0 && claimBattlePass !== false));
    const battlePass = shouldClaimBp ? awardBattlePass(state, siteState) : 0;

    state.ledger.daily += daily;
    state.ledger.steam += steam;
    state.ledger.community += community;
    state.ledger.battlePass += battlePass;
    state.lifetimeArp += daily + steam + community + battlePass;

    days.push({
      day,
      nowMs,
      lifetimeArp: state.lifetimeArp,
      ledger: { ...state.ledger },
      equipped: currentLoadout(state.snapshot.artifacts).map(
        (artifact) => artifact.displayName,
      ),
      ...(state.personalHours !== undefined && {
        personalHours: state.personalHours,
      }),
      violations,
    });
  }

  return {
    personaId: persona.id,
    scenarioId,
    days,
    lifetimeArp: state.lifetimeArp,
    ledger: { ...state.ledger },
    violations: allViolations,
  };
}

/** Optimizer action-plan path with 24h cooldowns. */
export function simulateMonth(
  persona: PersonaFixture,
  scenarioId: string,
  scenario: (dayOffset: number, nowMs: number) => SiteState,
): MonthSimResult {
  return runLifetimeSim(persona, scenarioId, scenario, guidedStrategy, true);
}

/**
 * Reference lifetime-ARP player: same cooldown rules, smarter lump/BP timing.
 */
export function simulateOracleMonth(
  persona: PersonaFixture,
  scenarioId: string,
  scenario: (dayOffset: number, nowMs: number) => SiteState,
): MonthSimResult {
  return runLifetimeSim(persona, scenarioId, scenario, oracleStrategy, false);
}

export function compareCommunityLumps(
  guided: MonthSimResult,
  oracle: MonthSimResult,
): {
  guidedCommunity: number;
  oracleCommunity: number;
  missedArp: number;
  missedDays: { day: number; guidedGain: number; oracleGain: number }[];
} {
  const missedDays: { day: number; guidedGain: number; oracleGain: number }[] =
    [];
  for (let day = 0; day < guided.days.length; day += 1) {
    const guidedGain =
      guided.days[day]!.ledger.community -
      (guided.days[day - 1]?.ledger.community ?? 0);
    const oracleGain =
      oracle.days[day]!.ledger.community -
      (oracle.days[day - 1]?.ledger.community ?? 0);
    if (oracleGain > guidedGain) {
      missedDays.push({ day, guidedGain, oracleGain });
    }
  }
  return {
    guidedCommunity: guided.ledger.community,
    oracleCommunity: oracle.ledger.community,
    missedArp: oracle.ledger.community - guided.ledger.community,
    missedDays,
  };
}

export function compareToOracle(
  sim: MonthSimResult,
  persona: PersonaFixture,
  scenario: (dayOffset: number, nowMs: number) => SiteState,
): {
  simArp: number;
  oracleArp: number;
  delta: number;
  oracleLedger: ArpLedger;
} {
  const oracle = simulateOracleMonth(persona, sim.scenarioId, scenario);
  return {
    simArp: sim.lifetimeArp,
    oracleArp: oracle.lifetimeArp,
    delta: sim.lifetimeArp - oracle.lifetimeArp,
    oracleLedger: oracle.ledger,
  };
}

export { COOLDOWN_MS };

export { ALL_PERSONAS } from '../fixtures/personas/index';

export { assertNoViolations } from '../audit/invariants';
export { ALL_SCENARIOS } from '../fixtures/scenarios/index';

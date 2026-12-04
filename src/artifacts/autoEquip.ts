import { debugActionTrace } from './debugTrace';
import { isSameLoadout } from './loadoutFormat';
import { buildActionPlanDetailed } from './plan/buildActionPlan';
import type { ActionTodo, EquipComboKey } from './plan/types';
import type { OptimizerResult, ScoredCombo } from './optimizer';
import { requiresRemoteSnapshotHydrate } from './remoteScrape';
import type { ArtifactSnapshot } from './scraper';
import {
  hasElapsedShowroomLock,
  isAutoEquipEnabled,
  type ArtifactOptimizerSettings,
} from './settings';
import type { SiteState } from './siteState';
import { didConfirmAndApplyCombo } from './ui/actions';
import { showAoToast } from './ui/dialog';
import {
  gatheredCache,
  gatherData,
  type GatheredData,
} from './ui/gather';

interface AutoEquipSource {
  settings: ArtifactOptimizerSettings;
  result: OptimizerResult;
  siteState: SiteState;
  nowMs: number;
}

/**
Wait for in-flight cache→hydrate gathers to finish before touching slots.
Fail-safe: prefer skipping over racing a stale plan.
*/
const AUTO_EQUIP_SETTLE_MS = 1000;

const runtime: {
  isApplying: boolean;
  /**
  Fingerprint of a failed ready equip — skip re-attempt until plan changes.
  */
  failedFingerprint?: string;
  generation: number;
  settleTimer?: ReturnType<typeof setTimeout>;
} = {
  isApplying: false,
  generation: 0,
};

function isEquipReadyNow(todo: ActionTodo): boolean {
  return (
    todo.equipCombo !== undefined && (todo.urgency?.readyAtMs ?? 0) <= 0
  );
}

/**
Prefer All-ARP% when both are ready (CE/BP piggyback). Otherwise recommended
/`best`. Never auto-strip All-ARP% for a flatter set.
*/
function readyEquipTodo(
  todos: ActionTodo[],
  result: OptimizerResult,
): ActionTodo | undefined {
  const ready = todos.filter((todo) => isEquipReadyNow(todo));
  const allArp = ready.find((todo) => todo.equipCombo === 'allArp');
  if (allArp) {
    return allArp;
  }
  const best = ready.find((todo) => todo.equipCombo === 'best');
  if (!best) {
    return undefined;
  }
  const target = result.best;
  const currentPct = result.current?.allArpPct ?? 0;
  const targetPct = target?.allArpPct ?? 0;
  // Fail-safe: do not auto-replace an active All-ARP% set with a flatter one.
  if (currentPct > 0 && targetPct < currentPct) {
    return undefined;
  }
  return best;
}

function equipFingerprint(
  comboKey: EquipComboKey,
  result: OptimizerResult,
): string {
  const combo = comboForKey(comboKey, result);
  const ids = (combo?.artifacts ?? [])
    .map((artifact) => artifact.instanceId)
    .toSorted((left, right) => left - right);
  return `${comboKey}:${ids.join(',')}`;
}

function comboForKey(
  key: EquipComboKey,
  result: OptimizerResult,
): ScoredCombo | undefined {
  return key === 'allArp' ? result.allArpLoadout : result.best;
}

function labelForKey(key: EquipComboKey): string {
  return key === 'allArp' ? 'All-ARP%' : 'recommended';
}

function isGatheredData(
  source: AutoEquipSource | GatheredData,
): source is GatheredData {
  return 'snapshot' in source;
}

function abortAutoEquip(reason: string, detail?: unknown): void {
  console.warn(`[AWA Toolkit] Auto-equip skipped — ${reason}`);
  debugActionTrace(`auto-equip abort: ${reason}`, detail);
}

function summarizeTodos(todos: ActionTodo[]): unknown[] {
  return todos.slice(0, 8).map((todo, index) => ({
    rank: index + 1,
    text: todo.text,
    equipCombo: todo.equipCombo,
    readyAtMs: todo.urgency?.readyAtMs,
    kind: todo.kind,
  }));
}

function summarizeCombo(combo: ScoredCombo | undefined): unknown {
  if (!combo) {
    return undefined;
  }
  return {
    allArpPct: combo.allArpPct,
    names: combo.artifacts.map((artifact) => artifact.displayName),
    instanceIds: comboInstanceIds(combo),
  };
}

function comboInstanceIds(combo: ScoredCombo): number[] {
  return combo.artifacts
    .map((artifact) => artifact.instanceId)
    .toSorted((left, right) => left - right);
}

/**
Auto-equip needs a fresh Showroom snapshot (inventory + lock icons). Cache-only
gathers during page load / before hydrate must not fire equips.
*/
export function isGatherReadyForAutoEquip(data: GatheredData): boolean {
  const snapshot = data.snapshot;
  if (!snapshot || snapshot.artifacts.length === 0) {
    return false;
  }
  if (requiresRemoteSnapshotHydrate(snapshot)) {
    return false;
  }
  if (hasElapsedShowroomLock(data.settings, snapshot.slotLocks)) {
    return false;
  }
  return true;
}

/**
Fail-safe checks on the target loadout before any slot API call.
*/
export function isAutoEquipComboSafe(
  comboKey: EquipComboKey,
  combo: ScoredCombo | undefined,
  snapshot: ArtifactSnapshot | undefined,
  current: ScoredCombo | undefined,
  result?: OptimizerResult,
): boolean {
  if (!combo || combo.artifacts.length === 0) {
    return false;
  }
  if (!snapshot || snapshot.artifacts.length === 0) {
    return false;
  }
  if (comboKey === 'allArp' && combo.allArpPct <= 0) {
    return false;
  }
  // Toast/plan key must match the optimizer loadout we will apply.
  const expected = result ? comboForKey(comboKey, result) : combo;
  if (
    expected &&
    comboInstanceIds(combo).join(',') !== comboInstanceIds(expected).join(',')
  ) {
    return false;
  }
  if (isSameLoadout(combo.artifacts, current?.artifacts)) {
    return false;
  }
  const currentPct = current?.allArpPct ?? 0;
  if (currentPct > 0 && combo.allArpPct < currentPct) {
    return false;
  }
  const ownedIds = new Set(
    snapshot.artifacts.map((artifact) => artifact.instanceId),
  );
  return combo.artifacts.every((artifact) => ownedIds.has(artifact.instanceId));
}

function resolveReadyEquip(
  data: GatheredData,
): { comboKey: EquipComboKey; combo: ScoredCombo } | undefined {
  const { todos } = buildActionPlanDetailed(
    data.result,
    data.settings,
    data.siteState,
    data.nowMs,
  );
  const ready = readyEquipTodo(todos, data.result);
  const comboKey = ready?.equipCombo;
  debugActionTrace('auto-equip resolve plan', {
    topTodos: summarizeTodos(todos),
    readyText: ready?.text,
    readyEquipCombo: comboKey,
    current: summarizeCombo(data.result.current),
    best: summarizeCombo(data.result.best),
    allArp: summarizeCombo(data.result.allArpLoadout),
  });
  if (!comboKey) {
    return undefined;
  }
  const combo = comboForKey(comboKey, data.result);
  if (
    !combo ||
    !isAutoEquipComboSafe(
      comboKey,
      combo,
      data.snapshot,
      data.result.current,
      data.result,
    )
  ) {
    debugActionTrace('auto-equip resolve rejected unsafe combo', {
      comboKey,
      combo: summarizeCombo(combo),
    });
    return undefined;
  }
  return { comboKey, combo };
}

async function applyReadyEquip(
  comboKey: EquipComboKey,
  generation: number,
): Promise<void> {
  if (runtime.isApplying || runtime.generation !== generation) {
    return;
  }
  runtime.isApplying = true;
  try {
    debugActionTrace('auto-equip pre-apply remote refresh', {
      generation,
      intendedComboKey: comboKey,
    });
    const fresh = await gatherData({
      remote: true,
      scheduleAutoEquip: false,
    });
    if (runtime.generation !== generation) {
      abortAutoEquip('newer gather superseded pre-apply refresh', {
        generation,
        runtimeGeneration: runtime.generation,
      });
      return;
    }
    if (!isAutoEquipEnabled(fresh.settings)) {
      abortAutoEquip('auto-equip disabled during refresh');
      return;
    }
    if (!isGatherReadyForAutoEquip(fresh)) {
      abortAutoEquip('Showroom state not settled after refresh');
      return;
    }

    const resolved = resolveReadyEquip(fresh);
    if (resolved?.comboKey !== comboKey) {
      abortAutoEquip('plan no longer wants this equip after refresh', {
        intendedComboKey: comboKey,
        resolvedComboKey: resolved?.comboKey,
        resolved: summarizeCombo(resolved?.combo),
      });
      return;
    }

    const fingerprint = equipFingerprint(comboKey, fresh.result);
    if (runtime.failedFingerprint === fingerprint) {
      abortAutoEquip('same loadout already failed this session', {
        fingerprint,
      });
      return;
    }

    const applyDetail = {
      comboKey,
      instanceIds: comboInstanceIds(resolved.combo),
      allArpPct: resolved.combo.allArpPct,
      names: resolved.combo.artifacts.map((artifact) => artifact.displayName),
    };
    console.info('[AWA Toolkit] Auto-equip applying', applyDetail);
    debugActionTrace('auto-equip applying', applyDetail);
    showAoToast(`Auto-equipping ${labelForKey(comboKey)}…`);
    const didApply = await didConfirmAndApplyCombo(
      resolved.combo,
      fresh.result.current,
      fresh.settings,
      labelForKey(comboKey),
      { result: fresh.result, skipConfirm: true },
    );
    if (runtime.generation !== generation) {
      return;
    }
    debugActionTrace('auto-equip apply finished', {
      didApply,
      fingerprint,
    });
    if (didApply) {
      delete runtime.failedFingerprint;
    } else {
      runtime.failedFingerprint = fingerprint;
    }
  } catch (error) {
    console.warn('[AWA Toolkit] Auto-equip failed', error);
    abortAutoEquip('unexpected error', {
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    runtime.isApplying = false;
  }
}

function runSettledAutoEquip(generation: number): void {
  if (runtime.generation !== generation || runtime.isApplying) {
    return;
  }
  const data = gatheredCache.current;
  if (!data || !isAutoEquipEnabled(data.settings)) {
    debugActionTrace('auto-equip settle skipped', {
      generation,
      hasData: Boolean(data),
      enabled: Boolean(data && isAutoEquipEnabled(data.settings)),
    });
    return;
  }
  if (!isGatherReadyForAutoEquip(data)) {
    abortAutoEquip('cache not settled at fire time');
    return;
  }

  const resolved = resolveReadyEquip(data);
  if (!resolved || runtime.generation !== generation) {
    debugActionTrace('auto-equip settle: nothing ready', {
      generation,
      runtimeGeneration: runtime.generation,
    });
    return;
  }
  debugActionTrace('auto-equip settle: applying ready equip', {
    generation,
    comboKey: resolved.comboKey,
    combo: summarizeCombo(resolved.combo),
  });
  void applyReadyEquip(resolved.comboKey, generation);
}

/**
Apply a ready action-plan equip when Auto-equip is on.

Call only from the settled gather the UI just painted (see
`armAutoEquipFromPaintedGather`). Cache-only / mid-hydrate gathers must not
call this — that is how toast/UI can show All-ARP% while slots get a stale plan.

Fail-safe: settle debounce, fresh remote re-gather before any slot change,
abort if plan/loadout mismatch, never strip All-ARP% for a flatter auto set,
never interrupt an in-flight apply.
*/
export function scheduleAutoEquip(source: AutoEquipSource | GatheredData): void {
  if (runtime.isApplying) {
    debugActionTrace('auto-equip schedule ignored: applying');
    return;
  }

  runtime.generation += 1;
  const generation = runtime.generation;
  if (runtime.settleTimer !== undefined) {
    clearTimeout(runtime.settleTimer);
    delete runtime.settleTimer;
  }

  if (!isAutoEquipEnabled(source.settings)) {
    delete runtime.failedFingerprint;
    debugActionTrace('auto-equip schedule skipped: disabled');
    return;
  }
  if (!isGatheredData(source) || !isGatherReadyForAutoEquip(source)) {
    debugActionTrace('auto-equip schedule skipped: not ready', {
      isGathered: isGatheredData(source),
      gatherReady:
        isGatheredData(source) && isGatherReadyForAutoEquip(source),
      scrapedAt: isGatheredData(source)
        ? source.snapshot?.scrapedAt
        : undefined,
    });
    return;
  }

  debugActionTrace('auto-equip armed (settle wait)', {
    generation,
    settleMs: AUTO_EQUIP_SETTLE_MS,
    nowMs: source.nowMs,
    current: summarizeCombo(source.result.current),
    best: summarizeCombo(source.result.best),
    allArp: summarizeCombo(source.result.allArpLoadout),
  });
  runtime.settleTimer = setTimeout(() => {
    delete runtime.settleTimer;
    runSettledAutoEquip(generation);
  }, AUTO_EQUIP_SETTLE_MS);
}

/**
Swap-ready timer from notifications fired — re-gather then equip if still ready.
*/
export async function onSwapScheduleDueForAutoEquip(): Promise<void> {
  try {
    // Remote gather only — do not arm from an intermediate cache paint.
    const data = await gatherData({ remote: true });
    scheduleAutoEquip(data);
  } catch (error) {
    console.warn('[AWA Toolkit] Auto-equip after swap schedule failed', error);
  }
}

import { buildActionPlanDetailed } from './plan/buildActionPlan';
import type { ActionTodo, EquipComboKey } from './plan/types';
import type { OptimizerResult } from './optimizer';
import {
  isAutoEquipEnabled,
  type ArtifactOptimizerSettings,
} from './settings';
import type { SiteState } from './siteState';
import { didConfirmAndApplyCombo } from './ui/actions';
import { showAoToast } from './ui/dialog';
import { gatherData, type GatheredData } from './ui/gather';

interface AutoEquipSource {
  settings: ArtifactOptimizerSettings;
  result: OptimizerResult;
  siteState: SiteState;
  nowMs: number;
}

const runtime: {
  isApplying: boolean;
  /**
  Fingerprint of a failed ready equip — skip re-attempt until plan changes.
  */
  failedFingerprint?: string;
  generation: number;
} = {
  isApplying: false,
  generation: 0,
};

function readyEquipTodo(todos: ActionTodo[]): ActionTodo | undefined {
  return todos.find((todo) => todo.equipCombo !== undefined);
}

function equipFingerprint(
  comboKey: EquipComboKey,
  result: OptimizerResult,
): string {
  const combo = comboKey === 'allArp' ? result.allArpLoadout : result.best;
  const ids = (combo?.artifacts ?? [])
    .map((artifact) => artifact.instanceId)
    .toSorted((left, right) => left - right);
  return `${comboKey}:${ids.join(',')}`;
}

function comboForKey(
  key: EquipComboKey,
  result: OptimizerResult,
): OptimizerResult['best'] {
  return key === 'allArp' ? result.allArpLoadout : result.best;
}

function labelForKey(key: EquipComboKey): string {
  return key === 'allArp' ? 'All-ARP%' : 'recommended';
}

async function applyReadyEquip(
  source: AutoEquipSource,
  comboKey: EquipComboKey,
): Promise<void> {
  const fingerprint = equipFingerprint(comboKey, source.result);
  if (runtime.failedFingerprint === fingerprint || runtime.isApplying) {
    return;
  }
  runtime.isApplying = true;
  const generation = runtime.generation;
  try {
    showAoToast(`Auto-equipping ${labelForKey(comboKey)}…`);
    const didApply = await didConfirmAndApplyCombo(
      comboForKey(comboKey, source.result),
      source.result.current,
      source.settings,
      labelForKey(comboKey),
      { result: source.result, skipConfirm: true },
    );
    if (didApply) {
      delete runtime.failedFingerprint;
    } else if (runtime.generation === generation) {
      runtime.failedFingerprint = fingerprint;
    }
  } finally {
    runtime.isApplying = false;
  }
}

/**
Apply a ready action-plan equip when Auto-equip is on.
Deferred waits are armed by the shared swap notification timer.
*/
export function scheduleAutoEquip(source: AutoEquipSource | GatheredData): void {
  runtime.generation += 1;
  const generation = runtime.generation;

  if (!isAutoEquipEnabled(source.settings)) {
    delete runtime.failedFingerprint;
    return;
  }

  const { todos } = buildActionPlanDetailed(
    source.result,
    source.settings,
    source.siteState,
    'nowMs' in source ? source.nowMs : Date.now(),
  );

  const ready = readyEquipTodo(todos);
  if (!ready?.equipCombo || runtime.generation !== generation) {
    return;
  }
  void applyReadyEquip(source, ready.equipCombo);
}

/**
Swap-ready timer from notifications fired — re-gather then equip if still ready.
*/
export async function onSwapScheduleDueForAutoEquip(): Promise<void> {
  try {
    const data = await gatherData({ remote: true });
    scheduleAutoEquip(data);
  } catch (error) {
    console.warn('[AWA Toolkit] Auto-equip after swap schedule failed', error);
  }
}

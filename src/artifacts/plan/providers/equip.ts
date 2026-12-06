import type { TaskCandidate } from '../../../planner';
import {
  pushAllArpGuardTodos,
  pushScheduledAllArpTodos,
} from '../battlePassTodos';
import type { PlanContext } from '../buildActionPlan';
import {
  buildSwapEquipTodos,
  deferredFlatsTodo,
  deferredSteamTodo,
  pushEquipPlanTodos,
  pushLockedCommunityAllArpTodos,
  shouldFoldDeferredSteam,
} from '../equipTodos';
import { actionTodoToTask } from '../todoAdapter';
import type { ActionTodo } from '../types';

function appendSwapOrPlanEquipTodos(
  pushEquipCandidate: (todo: ActionTodo, label: string) => void,
  context: PlanContext,
): void {
  const {
    result,
    settings,
    siteState,
    best,
    current,
    isMatchingLoadout,
    isLocked,
    waitMs,
    isNeedsSwap,
    hasAllArpEquipped,
    hasOwnedAllArp,
    beforeSwapCount,
    nowMs,
  } = context;

  if (best && isNeedsSwap) {
    const swap = buildSwapEquipTodos({
      best,
      current,
      settings,
      siteState,
      isLocked,
      waitMs,
      beforeSwapCount,
      upgrades: result.upgrades,
      isPreloadNextUtcDay: result.preloadNextUtcDay === true,
      nowMs,
      ...(result.slotLocks && { slotLocks: result.slotLocks }),
      ...(result.deferredSteam && { deferredSteam: result.deferredSteam }),
    });
    for (const todo of swap.immediate) {
      pushEquipCandidate(todo, 'swapNow');
    }
    for (const todo of swap.later) {
      pushEquipCandidate(todo, 'swapLater');
    }
    return;
  }

  const equipTodos: ActionTodo[] = [];
  pushEquipPlanTodos(equipTodos, {
    best,
    siteState,
    isMatchingLoadout,
    isLocked,
    waitMs,
    hasOwnedAllArp,
    hasAllArpEquipped,
    upgrades: result.upgrades,
  });
  for (const todo of equipTodos) {
    pushEquipCandidate(todo, 'plan');
  }
}

export function provideEquip(context: PlanContext): TaskCandidate[] {
  const candidates: TaskCandidate[] = [];

  const {
    result,
    settings,
    siteState,
    best,
    isLocked,
    plan,
    waitMs,
    isNeedsSwap,
    hasAllArpEquipped,
    hasOwnedAllArp,
    shouldDeferBattlePassClaim,
    hasPlannedAllArp,
    allArpSchedule,
    nowMs,
  } = context;

  let equipTodoIndex = 0;
  function pushEquipCandidate(todo: ActionTodo, label: string): void {
    candidates.push(
      actionTodoToTask(todo, `equip:${label}:${String(equipTodoIndex++)}`),
    );
  }

  // Always — flat "best" matching current used to skip this entirely.
  const lockedCeTodos: ActionTodo[] = [];
  pushLockedCommunityAllArpTodos(lockedCeTodos, {
    siteState,
    isLocked,
    waitMs,
    hasOwnedAllArp,
    hasAllArpEquipped,
    nowMs,
  });
  const hasLockedCeAllArp = lockedCeTodos.some((todo) => todo.tone === 'warn');
  for (const todo of lockedCeTodos) {
    pushEquipCandidate(todo, 'lockedCe');
  }

  appendSwapOrPlanEquipTodos(pushEquipCandidate, context);

  const guardTodos: ActionTodo[] = [];
  pushAllArpGuardTodos(guardTodos, siteState, {
    ownsAllArp: hasOwnedAllArp,
    hasAllArpEquipped,
    isLocked,
    deferBattlePassClaims: shouldDeferBattlePassClaim,
    hasPlannedAllArp,
    hasDeferredAllArp: result.deferredAllArp !== undefined,
    // Locked CE personal grind schedules All-ARP% even when flat wins weeklyArp.
    hasScheduledAllArp: allArpSchedule.hasScheduledAllArp || hasLockedCeAllArp,
    allArpLoadout: result.allArpLoadout,
  });
  for (const todo of guardTodos) {
    pushEquipCandidate(todo, 'guard');
  }

  if (result.deferredFlats && result.deferredFlats.artifacts.length > 0) {
    pushEquipCandidate(
      deferredFlatsTodo(result.deferredFlats, siteState, nowMs),
      'deferredFlats',
    );
  }

  if (
    result.deferredSteam &&
    !shouldFoldDeferredSteam(best, result.deferredSteam, isNeedsSwap)
  ) {
    pushEquipCandidate(
      deferredSteamTodo(result.deferredSteam, siteState, nowMs),
      'deferredSteam',
    );
  }

  const scheduledTodos: ActionTodo[] = [];
  pushScheduledAllArpTodos(
    scheduledTodos,
    result,
    settings,
    siteState,
    plan,
    isNeedsSwap,
    allArpSchedule.shouldAddEquipTodo,
    nowMs,
  );
  for (const todo of scheduledTodos) {
    pushEquipCandidate(todo, 'scheduledAllArp');
  }

  return candidates;
}

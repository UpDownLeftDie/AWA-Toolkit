import type { TaskCandidate } from '../../../planner';
import type { PlanContext } from '../buildActionPlan';
import { actionTodoToTask } from '../todoAdapter';
import type { ActionTodo } from '../types';
import { pushBattlePassTodo, pushStartBattlePassTodo } from '../battlePassTodos';

export function provideBattlePass(context: PlanContext): TaskCandidate[] {
  const candidates: TaskCandidate[] = [];

  const startTodos: ActionTodo[] = [];
  pushStartBattlePassTodo(startTodos, context.siteState);
  for (const todo of startTodos) {
    candidates.push(actionTodoToTask(todo, 'bp:start'));
  }

  const claimTodos: ActionTodo[] = [];
  if (context.shouldDeferBattlePassClaim) {
    // Hold ARP Boosts for All-ARP%; still offer non-ARP claims now.
    pushBattlePassTodo(claimTodos, context.siteState, {
      ownsAllArp: context.hasOwnedAllArp,
      hasAllArpEquipped: false,
      afterAllArpEquipped: context.allArpSchedule.hasScheduledAllArp,
      allArpReadyAtMs: context.allArpSchedule.readyAtMs,
      nowMs: context.nowMs,
    });
  } else {
    // optimize said do not defer — claim ARP now when unequipped only if the
    // season ends before All-ARP% can go on (same predicate as defer=false).
    pushBattlePassTodo(claimTodos, context.siteState, {
      ownsAllArp: context.hasOwnedAllArp,
      hasAllArpEquipped: context.hasAllArpEquipped,
      seasonEndsBeforeAllArp:
        context.hasOwnedAllArp && !context.hasAllArpEquipped,
      nowMs: context.nowMs,
    });
  }
  for (const [index, todo] of claimTodos.entries()) {
    candidates.push(actionTodoToTask(todo, `bp:claim:${String(index)}`));
  }

  return candidates;
}

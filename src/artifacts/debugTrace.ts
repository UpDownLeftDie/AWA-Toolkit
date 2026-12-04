/**
Dev-only action/auto-equip trace (not a settings UI switch).

Userscript code is sandboxed; the page DevTools console talks to
`unsafeWindow`. Helpers and the enable flag live there.

In the page console:
  __AWA_ACTION_TRACE__ = true
  // reproduce…
  copy(__AWA_DUMP_ACTION_TRACE__())

Filter live logs for `[AWA Toolkit][trace]`.
*/

import { unsafeWindow } from '$';

const PREFIX = '[AWA Toolkit][trace]';
const MAX_LINES = 250;
const FLAG_KEY = '__AWA_ACTION_TRACE__';

const lines: string[] = [];

/**
Page `window` when available (what DevTools evaluates against); else sandbox.
*/
function traceHost(): object {
  try {
    return unsafeWindow;
  } catch {
    // Tampermonkey throws if the page context is gone.
  }
  return globalThis;
}

function isActionTraceFlagOn(): boolean {
  return Reflect.get(traceHost(), FLAG_KEY) === true;
}

export function isDebugActionTraceEnabled(): boolean {
  return isActionTraceFlagOn();
}

/**
Mirror the page flag into the userscript sandbox so plan-rank traces (which
read `globalThis`) stay in sync when DevTools flips `__AWA_ACTION_TRACE__`.
*/
function syncSandboxPlanTrace(isEnabled: boolean): void {
  Reflect.set(globalThis, '__AWA_PLAN_TRACE__', isEnabled);
  Reflect.set(globalThis, FLAG_KEY, isEnabled);
}

/**
Expose dump helpers on the page window. Safe to call repeatedly; does not
turn tracing on.
*/
export function installDebugActionTraceConsole(): void {
  const host = traceHost();
  Reflect.set(host, '__AWA_DUMP_ACTION_TRACE__', dumpDebugActionTrace);
  Reflect.set(host, '__AWA_ACTION_TRACE_LINES__', lines);
  Reflect.set(host, '__AWA_CLEAR_ACTION_TRACE__', clearDebugActionTrace);
  if (!isActionTraceFlagOn()) {
    return;
  }
  Reflect.set(host, '__AWA_PLAN_TRACE__', true);
  syncSandboxPlanTrace(true);
}

/**
Turn tracing on/off from code (also updates `__AWA_PLAN_TRACE__`).
*/
export function setDebugActionTraceEnabled(isEnabled: boolean): void {
  const host = traceHost();
  Reflect.set(host, FLAG_KEY, isEnabled);
  Reflect.set(host, '__AWA_PLAN_TRACE__', isEnabled);
  syncSandboxPlanTrace(isEnabled);
  installDebugActionTraceConsole();
}

function formatDetail(detail: unknown): string {
  try {
    return JSON.stringify(detail);
  } catch {
    // Circular / BigInt / etc. — avoid Object's default `[object Object]`.
    if (detail instanceof Error) {
      return JSON.stringify({ name: detail.name, message: detail.message });
    }
    return `[unserializable ${typeof detail}]`;
  }
}

/**
Append a line to the ring and `console.info` when the console flag is on.
*/
export function debugActionTrace(message: string, detail?: unknown): void {
  if (!isActionTraceFlagOn()) {
    return;
  }
  // Page console may have flipped the flag after install — keep sandbox in sync.
  syncSandboxPlanTrace(true);

  const stamp = new Date().toISOString();
  const line =
    detail === undefined
      ? `${PREFIX} ${stamp} ${message}`
      : `${PREFIX} ${stamp} ${message} ${formatDetail(detail)}`;
  lines.push(line);
  if (lines.length > MAX_LINES) {
    lines.splice(0, lines.length - MAX_LINES);
  }

  if (detail === undefined) {
    console.info(`${PREFIX} ${message}`);
  } else {
    console.info(`${PREFIX} ${message}`, detail);
  }
}

export function dumpDebugActionTrace(): string {
  return lines.join('\n');
}

export function clearDebugActionTrace(): void {
  lines.length = 0;
}

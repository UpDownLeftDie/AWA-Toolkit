import {
  areAccountActionsEnabled,
  getArtifactSettings,
} from '../settings';
import { escapeHtml } from './loadoutPlan';
import {
  DIALOG_ID,
  TOAST_ID,
  TOAST_MS,
  WORKING_TOAST_ID,
  ensureOptimizerStyles,
} from './styles';

const dialogState: {
  resolve?: (isConfirmed: boolean) => void;
  keyListener?: (event: KeyboardEvent) => void;
  doesEscapeConfirm?: boolean;
} = {};

function onDialogKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeAoDialog(dialogState.doesEscapeConfirm === true);
    return;
  }
  if (event.key !== 'Enter') {
    return;
  }

  event.preventDefault();
  event.stopImmediatePropagation();
  closeAoDialog(true);
}

function closeAoDialog(isConfirmed: boolean): void {
  if (dialogState.keyListener) {
    document.removeEventListener('keydown', dialogState.keyListener, {
      capture: true,
    });
    delete dialogState.keyListener;
  }
  const resolve = dialogState.resolve;
  delete dialogState.resolve;
  delete dialogState.doesEscapeConfirm;
  document.querySelector(`#${DIALOG_ID}`)?.remove();
  resolve?.(isConfirmed);
}

export interface AoDialogDetailBox {
  title?: string;
  lines: string[];
}

function renderDialogDetailBox(box: AoDialogDetailBox | undefined): string {
  if (!box || box.lines.length === 0) {
    return '';
  }
  const title = box.title
    ? `<div class="ao-dialog-box-title">${escapeHtml(box.title)}</div>`
    : '';
  const lines = box.lines
    .map(
      (line) =>
        `<div class="ao-dialog-box-line">${escapeHtml(line)}</div>`,
    )
    .join('');
  return `<div class="ao-dialog-box">${title}${lines}</div>`;
}

/**
Resolve when the user clicks OK (`true`) or dismisses (`false`).
*/
export function didAcceptAoDialog(options: {
  title?: string;
  message: string;
  /**
  Optional inset panel between `message` and `afterMessage` (e.g. ARP loss
  breakdown).
  */
  detailBox?: AoDialogDetailBox;
  afterMessage?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDanger?: boolean;
}): Promise<boolean> {
  ensureOptimizerStyles();
  closeAoDialog(false);

  const root = document.createElement('div');
  root.id = DIALOG_ID;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const title = options.title ?? 'Artifact Optimizer';
  root.setAttribute('aria-label', title);
  const cancelButton = options.cancelLabel
    ? `<button type="button" class="ao-secondary" data-ao-dialog="cancel">${escapeHtml(options.cancelLabel)}</button>`
    : '';
  const confirmClass = options.isDanger === true ? 'ao-danger' : '';
  const afterMessage = options.afterMessage
    ? `<div class="ao-dialog-message">${escapeHtml(options.afterMessage)}</div>`
    : '';
  root.innerHTML = `
    <div class="ao-dialog-scrim" data-ao-dialog="cancel"></div>
    <div class="ao-dialog">
      <div class="ao-dialog-title">${escapeHtml(title)}</div>
      <div class="ao-dialog-message">${escapeHtml(options.message)}</div>
      ${renderDialogDetailBox(options.detailBox)}
      ${afterMessage}
      <div class="ao-dialog-actions">
        ${cancelButton}
        <button type="button" class="${confirmClass}" data-ao-dialog="ok">${escapeHtml(options.confirmLabel ?? 'OK')}</button>
      </div>
    </div>
  `;

  return new Promise((resolve) => {
    dialogState.resolve = resolve;
    root.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }
      const actionElement = target.closest('[data-ao-dialog]');
      if (!(actionElement instanceof HTMLElement)) {
        return;
      }
      const action = actionElement.dataset.aoDialog;
      if (action === 'ok') {
        closeAoDialog(true);
        return;
      }
      if (action === 'cancel') {
        closeAoDialog(!options.cancelLabel);
      }
    });
    dialogState.doesEscapeConfirm = !options.cancelLabel;
    dialogState.keyListener = onDialogKeydown;
    document.addEventListener('keydown', onDialogKeydown, { capture: true });
    document.body.append(root);
    root.querySelector<HTMLButtonElement>('[data-ao-dialog="ok"]')?.focus();
  });
}

export async function showAoAlert(
  message: string,
  title?: string,
): Promise<void> {
  await didAcceptAoDialog({
    message,
    ...(title && { title }),
    confirmLabel: 'OK',
  });
}

export async function didConfirmAoDialog(
  message: string,
  options: {
    title?: string;
    confirmLabel?: string;
    isDanger?: boolean;
    detailBox?: AoDialogDetailBox;
    afterMessage?: string;
  } = {},
): Promise<boolean> {
  return didAcceptAoDialog({
    message,
    cancelLabel: 'Cancel',
    confirmLabel: options.confirmLabel ?? 'Confirm',
    ...(options.title && { title: options.title }),
    ...(options.isDanger === true && { isDanger: true }),
    ...(options.detailBox && { detailBox: options.detailBox }),
    ...(options.afterMessage && { afterMessage: options.afterMessage }),
  });
}

export function showAoToast(message: string): void {
  // Automations can run before <body> exists (document-start / early hydrate).
  // Never throw — a missing toast must not abort gather/automation.
  // querySelector: DOM typings treat document.body as always present.
  const host = document.querySelector('body');
  if (!host) {
    console.log('[AWA Toolkit]', message);
    return;
  }
  ensureOptimizerStyles();
  document.querySelector(`#${TOAST_ID}`)?.remove();
  const toast = document.createElement('div');
  toast.id = TOAST_ID;
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  host.append(toast);
  setTimeout(() => {
    toast.remove();
  }, TOAST_MS);
}

function workingToastElementId(kind: string): string {
  return `${WORKING_TOAST_ID}-${kind}`;
}

/**
Persistent status toast for background work (no auto-dismiss).
`kind` stacks watch/read when both run (e.g. "watch" | "read").
*/
export function showAoWorkingToast(kind: string, message: string): void {
  const host = document.querySelector('body');
  if (!host) {
    console.log('[AWA Toolkit]', message);
    return;
  }
  ensureOptimizerStyles();
  const id = workingToastElementId(kind);
  let toast = document.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  if (!toast) {
    toast = document.createElement('div');
    toast.id = id;
    toast.className = 'ao-working-toast';
    toast.dataset.kind = kind;
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    const spin = document.createElement('span');
    spin.className = 'ao-working-toast__spin';
    spin.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'ao-working-toast__text';
    toast.append(spin, text);
    host.append(toast);
  }
  const text = toast.querySelector('.ao-working-toast__text');
  if (text) {
    text.textContent = message;
  }
}

export function hideAoWorkingToast(kind: string): void {
  document.querySelector(`#${CSS.escape(workingToastElementId(kind))}`)?.remove();
}

const ACCOUNT_ACTIONS_OFF_MESSAGE =
  'Account actions are off. Enable them in the full panel.';

export async function didAllowAccountActions(): Promise<boolean> {
  if (areAccountActionsEnabled(await getArtifactSettings())) {
    return true;
  }
  await showAoAlert(ACCOUNT_ACTIONS_OFF_MESSAGE, 'Account actions off');
  return false;
}

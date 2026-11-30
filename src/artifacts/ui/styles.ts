import { documentHead } from "../../pageGlobals";

export const MODAL_ID = "alienware-artifact-optimizer";
export const INLINE_ID = "alienware-artifact-optimizer-inline";
export const CC_PANEL_ID = "alienware-artifact-optimizer-cc";
export const ACH_PANEL_ID = "alienware-artifact-optimizer-ach";
export const BP_CLAIM_BAR_ID = "alienware-artifact-optimizer-bp-claim";
export const STYLE_ID = "alienware-artifact-optimizer-styles";
export const BACKDROP_ID = "alienware-artifact-optimizer-backdrop";
export const DIALOG_ID = "alienware-artifact-optimizer-dialog";
export const TWITCH_SETTINGS_ID = "alienware-artifact-optimizer-twitch-settings";
export const TOAST_ID = "alienware-artifact-optimizer-toast";
/**
Persistent background-work toast (watch/read catch-up). Separate from flash toasts.
*/
export const WORKING_TOAST_ID = "alienware-artifact-optimizer-working-toast";
export const ARTIFACT_TIP_ID = "ao-artifact-tip-float";
export const TOAST_MS = 2200;

/**
Shared modal positioning — light-DOM CSS, shadow :host, and inline !important.
*/
export const MODAL_LAYOUT: readonly (readonly [string, string])[] = [
  ["position", "fixed"],
  ["top", "50%"],
  ["left", "50%"],
  ["transform", "translate(-50%, -50%)"],
  ["z-index", "10001"],
  ["width", "min(560px, 94vw)"],
  ["max-height", "90vh"],
  ["overflow-y", "auto"],
];

export const BACKDROP_LAYOUT: readonly (readonly [string, string])[] = [
  ["position", "fixed"],
  ["inset", "0"],
  ["background", "rgba(0, 0, 0, 0.85)"],
  ["z-index", "10000"],
];

function cssDeclarations(
  layout: readonly (readonly [string, string])[],
): string {
  return layout
    .map(([property, value]) => `${property}: ${value};`)
    .join("\n        ");
}

/**
Host-only chrome for light DOM. Panel paint lives in each shadow tree.
*/
function buildOptimizerCss(): string {
  return `
      #${BACKDROP_ID} {
        display: none;
        ${cssDeclarations(BACKDROP_LAYOUT)}
      }
      #${MODAL_ID} {
        display: none;
        ${cssDeclarations(MODAL_LAYOUT)}
        background: transparent;
      }
      #${INLINE_ID},
      #${CC_PANEL_ID},
      #${ACH_PANEL_ID} {
        display: block;
        margin: 16px 0;
        width: 100%;
        max-width: 100%;
        box-sizing: border-box;
      }
      body > #${INLINE_ID},
      body > #${CC_PANEL_ID},
      body > #${ACH_PANEL_ID},
      html > #${INLINE_ID},
      html > #${CC_PANEL_ID},
      html > #${ACH_PANEL_ID} {
        margin: 88px auto 16px;
        padding: 0 16px;
        max-width: 1100px;
      }
      #${DIALOG_ID} {
        position: fixed;
        inset: 0;
        z-index: 10002;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #${DIALOG_ID}[hidden] {
        display: none !important;
      }
      #${DIALOG_ID} .ao-dialog-scrim {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, 0.85);
      }
      #${DIALOG_ID} .ao-dialog {
        position: relative;
        z-index: 1;
        width: min(420px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 20px;
        box-shadow: 0 12px 40px rgba(0, 0, 0, 0.85);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        line-height: 1.45;
      }
      #${DIALOG_ID} .ao-dialog-title {
        margin: 0 0 10px;
        color: #00bc8c;
        font-size: 1.1em;
        font-weight: bold;
      }
      #${DIALOG_ID} .ao-dialog-message {
        margin: 0 0 16px;
        color: #eee;
        white-space: pre-wrap;
      }
      #${DIALOG_ID} .ao-dialog-box {
        margin: 0 0 16px;
        padding: 10px 12px;
        background: #111;
        border: 1px solid #333;
        border-radius: 6px;
        color: #ccc;
        font-size: 13px;
        line-height: 1.4;
      }
      #${DIALOG_ID} .ao-dialog-box-title {
        margin: 0 0 6px;
        color: #9ad8c4;
        font-size: 12px;
        font-weight: 600;
      }
      #${DIALOG_ID} .ao-dialog-box-line {
        margin: 0;
        white-space: pre-wrap;
      }
      #${DIALOG_ID} .ao-dialog-box-line + .ao-dialog-box-line {
        margin-top: 2px;
      }
      #${DIALOG_ID} .ao-dialog-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: flex-end;
      }
      #${DIALOG_ID} button {
        background: #00bc8c;
        color: #fff;
        border: none;
        padding: 6px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      }
      #${DIALOG_ID} button.ao-secondary {
        background: #555;
      }
      #${DIALOG_ID} button.ao-danger {
        background: #e74c3c;
      }
      #${TWITCH_SETTINGS_ID} {
        position: fixed;
        inset: 0;
        z-index: 10002;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog-scrim {
        position: absolute;
        inset: 0;
        background: rgba(0, 0, 0, 0.85);
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog {
        position: relative;
        z-index: 1;
        width: min(480px, 94vw);
        max-height: 90vh;
        overflow-y: auto;
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 20px;
        box-shadow: 0 12px 40px rgba(0, 0, 0, 0.85);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
        line-height: 1.45;
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog-title {
        margin: 0 0 10px;
        color: #00bc8c;
        font-size: 1.15em;
        font-weight: bold;
      }
      #${TWITCH_SETTINGS_ID} .ao-heading {
        color: #00bc8c;
        font-size: 1.05em;
        font-weight: bold;
        margin: 14px 0 8px;
      }
      #${TWITCH_SETTINGS_ID} .ao-heading:first-of-type {
        margin-top: 0;
      }
      #${TWITCH_SETTINGS_ID} .ao-muted {
        color: #aaa;
        font-size: 0.9em;
        margin: 0 0 6px;
      }
      #${TWITCH_SETTINGS_ID} .ao-pick-rules {
        list-style: none;
        margin: 6px 0;
        padding: 0;
      }
      #${TWITCH_SETTINGS_ID} .ao-pick-rule {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 4px 0;
        color: #fff;
      }
      #${TWITCH_SETTINGS_ID} .ao-pick-rule-label {
        flex: 1;
        min-width: 0;
      }
      #${TWITCH_SETTINGS_ID} textarea.ao-textarea,
      #${TWITCH_SETTINGS_ID} input[type="text"] {
        display: block;
        width: 100%;
        box-sizing: border-box;
        margin: 6px 0 8px;
        padding: 6px 8px;
        background: #2a2a2a;
        color: #fff;
        border: 1px solid #555;
        border-radius: 3px;
        font-size: 14px;
        font-family: inherit;
      }
      #${TWITCH_SETTINGS_ID} textarea.ao-textarea {
        min-height: 72px;
        resize: vertical;
      }
      #${TWITCH_SETTINGS_ID} .ao-dialog-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: flex-end;
        margin-top: 16px;
      }
      #${TWITCH_SETTINGS_ID} button {
        background: #00bc8c;
        color: #fff;
        border: none;
        padding: 6px 12px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
      }
      #${TWITCH_SETTINGS_ID} button.ao-secondary {
        background: #555;
      }
      #${TWITCH_SETTINGS_ID} button.ao-pick-rule-move {
        width: auto;
        min-width: 28px;
        padding: 2px 6px;
        margin: 0;
      }
      #${TWITCH_SETTINGS_ID} button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      #${TOAST_ID} {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10003;
        max-width: min(420px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 10px 16px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
      }
      #${TOAST_ID}[hidden] {
        display: none !important;
      }
      .ao-working-toast {
        position: fixed;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10003;
        display: flex;
        align-items: center;
        gap: 10px;
        max-width: min(440px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 10px 16px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 14px;
      }
      .ao-working-toast[data-kind="watch"] {
        bottom: 24px;
      }
      .ao-working-toast[data-kind="read"] {
        bottom: 72px;
      }
      .ao-working-toast[data-kind="react"] {
        bottom: 120px;
      }
      .ao-working-toast__spin {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
        border: 2px solid rgba(0, 188, 140, 0.25);
        border-top-color: #00bc8c;
        border-radius: 50%;
        animation: ao-working-spin 0.8s linear infinite;
      }
      @keyframes ao-working-spin {
        to {
          transform: rotate(360deg);
        }
      }
      #${ARTIFACT_TIP_ID} {
        position: fixed;
        z-index: 10004;
        max-width: min(280px, 92vw);
        background: #1a1a1a;
        color: #fff;
        border: 1px solid #00bc8c;
        border-radius: 8px;
        padding: 10px 12px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 13px;
        line-height: 1.4;
        pointer-events: none;
      }
      #${ARTIFACT_TIP_ID}[hidden] {
        display: none !important;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-name {
        color: #00bc8c;
        font-weight: 700;
        margin: 0 0 4px;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-meta {
        color: #aaa;
        font-size: 0.92em;
        margin: 0 0 6px;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-effect {
        color: #fff;
        font-weight: 600;
      }
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-detail,
      #${ARTIFACT_TIP_ID} .ao-artifact-tip-set {
        color: #ccc;
        font-size: 0.92em;
        margin-top: 4px;
      }
      #ao-twitch-page-auth {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        padding: 4px 0 10px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        font-size: 13px;
        width: 100%;
        box-sizing: border-box;
        color: #ccc;
      }
      #ao-twitch-page-auth .ao-twitch-auth-compact {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        max-width: 100%;
      }
      #ao-twitch-page-auth .ao-twitch-auth-identity {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        padding: 3px 6px 3px 10px;
        border: 1px solid #3a3a3a;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.28);
        color: #c8c8c8;
      }
      #ao-twitch-page-auth .ao-twitch-auth-identity[hidden] {
        display: none !important;
      }
      #ao-twitch-page-auth #ao-twitch-auth-status {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 12em;
        color: #c8c8c8;
      }
      #ao-twitch-page-auth #ao-twitch-auth-status.ao-muted {
        color: #888;
      }
      #ao-twitch-page-auth button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin: 0;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-family: inherit;
        font-size: 12px;
        line-height: 1.2;
        color: #fff !important;
        background: #555;
        padding: 5px 10px;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-icon {
        width: 24px;
        height: 24px;
        padding: 0;
        border-radius: 999px;
        background: transparent;
        color: #9ad8c4 !important;
        font-size: 14px;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-icon:hover:not(:disabled) {
        background: rgba(0, 188, 140, 0.18);
        color: #00bc8c !important;
      }
      #ao-twitch-page-auth #ao-twitch-settings {
        width: 32px;
        height: 32px;
        color: #bbb !important;
      }
      #ao-twitch-page-auth #ao-twitch-settings svg {
        display: block;
        flex-shrink: 0;
      }
      #ao-twitch-page-auth #ao-twitch-settings:hover:not(:disabled) {
        color: #00bc8c !important;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-btn {
        background: #444;
      }
      #ao-twitch-page-auth button.ao-twitch-auth-btn:hover:not(:disabled) {
        background: #555;
      }
      #ao-twitch-page-auth button[hidden] {
        display: none !important;
      }
      #ao-twitch-page-auth button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
  `;
}

export function ensureOptimizerStyles(): void {
  let style = document.querySelector<HTMLStyleElement>(`#${STYLE_ID}`);
  if (!style) {
    style = document.createElement("style");
    style.id = STYLE_ID;
    (documentHead() ?? document.documentElement).append(style);
  }
  style.textContent = buildOptimizerCss();
}

export function applyOpaqueModalChrome(modal: HTMLElement): void {
  const paint: (readonly [string, string])[] = [
    ...MODAL_LAYOUT,
    ["background", "transparent"],
    ["opacity", "1"],
  ];
  for (const [property, value] of paint) {
    modal.style.setProperty(property, value, "important");
  }
}

export function applyOpaqueBackdropChrome(backdrop: HTMLElement): void {
  const paint: (readonly [string, string])[] = [
    ...BACKDROP_LAYOUT,
    ["background-color", "rgba(0, 0, 0, 0.85)"],
    ["opacity", "1"],
  ];
  for (const [property, value] of paint) {
    backdrop.style.setProperty(property, value, "important");
  }
}

type PanelShadowVariant = "modal" | "inline";

function buildPanelShadowCss(variant: PanelShadowVariant): string {
  const hostCss =
    variant === "modal"
      ? `
    :host {
      display: none;
      ${cssDeclarations(MODAL_LAYOUT)}
      box-sizing: border-box;
    }
  `
      : `
    :host {
      display: block;
      margin: 0;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
    }
  `;

  return `
    ${hostCss}
    .ao-panel,
    .ao-panel * {
      text-decoration: none !important;
      text-decoration-line: none !important;
      -webkit-text-fill-color: unset !important;
      text-transform: none !important;
      letter-spacing: normal !important;
      text-shadow: none !important;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif !important;
      box-sizing: border-box;
    }
    .ao-panel {
      display: block;
      background: #1a1a1a;
      color: #fff;
      padding: ${variant === "modal" ? "20px" : "16px"};
      border-radius: 8px;
      border: 1px solid ${variant === "modal" ? "#444" : "#00bc8c"};
      box-shadow: ${
        variant === "modal"
          ? "0 12px 40px rgba(0, 0, 0, 0.85)"
          : "0 0 10px rgba(0, 188, 140, 0.25)"
      };
      font-size: 14px;
      line-height: 1.4;
      width: 100%;
    }
    .ao-panel > * {
      display: block;
      width: 100%;
    }
    .ao-title {
      color: #fff !important;
      font-size: 1.4em !important;
      font-weight: bold !important;
      margin: 0 0 12px !important;
    }
    .ao-heading {
      color: #00bc8c !important;
      font-size: 1.05em !important;
      font-weight: bold !important;
      margin: 14px 0 8px !important;
    }
    .ao-heading:first-child {
      margin-top: 0 !important;
    }
    .ao-row {
      display: block;
      margin: 6px 0 6px 8px;
      color: #fff !important;
      line-height: 1.4;
    }
    .ao-panel .ao-artifact-tip {
      border-bottom: 1px dotted #00bc8c;
      cursor: help;
    }
    .ao-muted {
      color: #aaa !important;
      font-size: 0.9em !important;
    }
    .ao-credit {
      margin: 0 0 10px !important;
    }
    .ao-note {
      display: block;
      background: #2a2a2a;
      border-left: 3px solid #00bc8c;
      padding: 8px 10px;
      margin: 8px 0;
      color: #eee !important;
    }
    .ao-note > div + div {
      margin-top: 4px;
    }
    .ao-note-actions {
      margin-top: 8px;
    }
    .ao-status-details {
      margin: 8px 0 4px;
    }
    .ao-status-details summary {
      cursor: pointer;
      user-select: none;
    }
    .ao-status-details[open] summary {
      margin-bottom: 6px;
    }
    .ao-text-link {
      color: #00bc8c !important;
      text-decoration: underline !important;
      text-decoration-line: underline !important;
      cursor: pointer;
    }
    .ao-actions {
      display: flex !important;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
      width: 100%;
    }
    .ao-actions-sep {
      width: 1px;
      align-self: stretch;
      min-height: 28px;
      background: #555;
      margin: 0 4px;
    }
    .ao-todo-list {
      display: block;
      margin: 0 0 4px;
      padding: 0;
      list-style: none;
      width: 100%;
    }
    #ao-achievements {
      display: block;
      margin: 12px 0 4px;
      width: 100%;
    }
    .ao-achievements-block {
      display: block;
      margin: 0 0 4px;
      width: 100%;
    }
    .ao-achievements-block .ao-notify {
      margin-bottom: 8px;
    }
    .ao-notify > .ao-switch + .ao-switch {
      margin-top: 10px;
    }
    .ao-divider {
      display: block;
      border: 0;
      border-top: 1px solid #444;
      margin: 14px 0;
      width: 100%;
    }
    .ao-todo-item {
      display: flex;
      gap: 6px;
      margin: 6px 0;
      line-height: 1.45;
      color: #eee !important;
      align-items: flex-start;
    }
    .ao-todo-index {
      color: #00bc8c !important;
      font-weight: 600;
      flex: 0 0 auto;
      padding-top: 1px;
    }
    .ao-todo-item > .ao-upgrade-btn,
    .ao-todo-item > .ao-equip-btn,
    .ao-todo-item > .ao-claim-btn,
    .ao-todo-item > .ao-start-bp-btn,
    .ao-todo-item > .ao-twitch-btn {
      flex: 0 0 auto;
      padding: 4px 10px;
      font-size: 13px !important;
    }
    .ao-row .ao-upgrade-btn {
      margin-left: 8px;
    }
    .ao-todo-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .ao-todo-headline {
      display: block;
      font-weight: 600;
    }
    .ao-todo-loadout {
      display: block;
      color: #fff !important;
      margin: 2px 0 2px;
    }
    .ao-todo-reasons {
      display: block;
      margin: 4px 0 0;
      padding: 0 0 0 1.1em;
      list-style: disc;
      color: #ccc !important;
    }
    .ao-todo-reasons > li {
      display: list-item;
      margin: 2px 0;
    }
    .ao-todo-reason-text {
      display: block;
    }
    .ao-todo-reason-detail {
      display: block;
      margin-top: 1px;
      color: #aaa !important;
      font-size: 0.92em;
    }
    .ao-rank-trace .ao-trace-list {
      margin-top: 6px;
    }
    .ao-trace-item {
      display: flex;
      gap: 6px;
      margin: 4px 0;
      line-height: 1.4;
      color: #ccc !important;
      align-items: flex-start;
    }
    .ao-trace-item .ao-todo-headline {
      font-weight: 500;
      color: #ddd !important;
    }
    .ao-todo-muted {
      color: #aaa !important;
    }
    .ao-todo-warn {
      color: #f0c674 !important;
    }
    .ao-caution {
      display: block;
      margin: 0 0 10px;
      padding: 8px 10px;
      border: 1px solid #f0c674;
      border-radius: 6px;
      background: rgba(240, 198, 116, 0.12);
      color: #f0c674 !important;
    }
    .ao-caution .ao-todo-headline {
      font-weight: 700;
    }
    .ao-caution .ao-todo-reasons {
      color: #e6d5a3 !important;
      padding-left: 1.1em;
    }
    button {
      display: inline-block;
      width: auto;
      background: #00bc8c;
      color: #fff !important;
      border: none;
      padding: 6px 12px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 14px !important;
    }
    button[hidden] {
      display: none !important;
    }
    button.ao-secondary {
      background: #555;
    }
    .ao-twitch-auth-row,
    .ao-twitch-auth-compact {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .ao-twitch-auth-identity {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      padding: 3px 6px 3px 10px;
      border: 1px solid #3a3a3a;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.28);
      color: #c8c8c8 !important;
    }
    .ao-twitch-auth-identity[hidden] {
      display: none !important;
    }
    .ao-twitch-auth-identity-wide {
      flex: 1 1 auto;
      padding: 6px 12px;
      font-size: 13px !important;
      font-weight: 600;
    }
    .ao-twitch-auth-identity #ao-twitch-auth-status {
      color: inherit !important;
    }
    .ao-twitch-auth-identity #ao-twitch-auth-status.ao-twitch-auth-connected {
      color: #9ad8c4 !important;
    }
    .ao-twitch-auth-identity #ao-twitch-auth-status.ao-twitch-auth-disconnected {
      color: #f0c674 !important;
    }
    .ao-twitch-auth-settings {
      margin: 4px 0 10px;
    }
    button.ao-twitch-auth-icon {
      width: 24px;
      height: 24px;
      padding: 0;
      margin: 0;
      border-radius: 999px;
      background: transparent;
      color: #9ad8c4 !important;
      font-size: 14px;
      line-height: 1;
    }
    button.ao-twitch-auth-icon:hover:not(:disabled) {
      background: rgba(0, 188, 140, 0.18);
      color: #00bc8c !important;
    }
    button#ao-twitch-settings {
      width: 32px;
      height: 32px;
      color: #bbb !important;
    }
    button#ao-twitch-settings svg {
      display: block;
      flex-shrink: 0;
    }
    button#ao-twitch-settings:hover:not(:disabled) {
      color: #00bc8c !important;
    }
    button.ao-twitch-auth-btn {
      padding: 5px 10px;
      font-size: 12px !important;
    }
    button.ao-loadout-preview {
      white-space: normal;
      text-align: left;
      max-width: 100%;
    }
    button.ao-danger {
      background: #e74c3c;
    }
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    label.ao-toggle {
      display: block;
      margin: 4px 0 4px 8px;
      color: #fff !important;
    }
    input[type="number"],
    input[type="text"],
    select,
    textarea.ao-textarea {
      width: 90px;
      margin-left: 6px;
      padding: 2px 4px;
      background: #2a2a2a;
      color: #fff !important;
      border: 1px solid #555;
      border-radius: 3px;
      caret-color: #fff;
      font-size: 14px !important;
    }
    textarea.ao-textarea {
      display: block;
      width: calc(100% - 8px);
      min-height: 72px;
      margin: 6px 0 6px 8px;
      resize: vertical;
    }
    .ao-pick-rules {
      list-style: none;
      margin: 6px 0 6px 8px;
      padding: 0;
    }
    .ao-pick-rule {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 4px 0;
      color: #fff !important;
    }
    .ao-pick-rule-label {
      flex: 1;
      min-width: 0;
    }
    button.ao-pick-rule-move {
      width: auto;
      min-width: 28px;
      padding: 2px 6px;
      margin: 0;
    }
    #ao-twitch-title-pattern {
      display: block;
      width: calc(100% - 8px);
      margin: 6px 0 6px 8px;
    }
    select {
      width: auto;
      min-width: 120px;
    }
    input[type="checkbox"] {
      margin-right: 6px;
      accent-color: #00bc8c;
    }
    .ao-notify {
      display: block;
      margin: 0 0 12px;
      padding: 10px 12px;
      background: #222;
      border: 1px solid #333;
      border-radius: 8px;
    }
    .ao-switch {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      margin: 0;
      cursor: pointer;
      color: #fff !important;
    }
    .ao-switch-copy {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .ao-switch-title {
      font-weight: 600;
      color: #fff !important;
    }
    .ao-switch-hint {
      color: #aaa !important;
      font-size: 0.88em !important;
      line-height: 1.4;
    }
    .ao-switch-input {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .ao-switch-track {
      position: relative;
      flex: 0 0 auto;
      width: 44px;
      height: 24px;
      border-radius: 999px;
      background: #3a3a3a;
      box-shadow: inset 0 0 0 1px #555;
      transition: background 0.16s ease, box-shadow 0.16s ease;
    }
    .ao-switch-knob {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
      transition: transform 0.16s ease;
    }
    .ao-switch-input:checked + .ao-switch-track {
      background: #00bc8c;
      box-shadow: inset 0 0 0 1px #00bc8c;
    }
    .ao-switch-input:checked + .ao-switch-track .ao-switch-knob {
      transform: translateX(20px);
    }
    .ao-switch-input:focus-visible + .ao-switch-track {
      outline: 2px solid #00bc8c;
      outline-offset: 3px;
    }
    .ao-notify-types,
    .ao-account-action-subs {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid #333;
    }
    .ao-notify-types[data-off],
    .ao-account-action-subs[data-off] {
      opacity: 0.45;
      pointer-events: none;
    }
    .ao-body {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 10px;
      padding: 12px 12px 12px 14px;
      border-left: 2px solid #00bc8c55;
      border-top: 1px solid #333;
    }
    .ao-body--off {
      opacity: 0.45;
      pointer-events: none;
    }
    .ao-ach-sub {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 6px;
      padding: 10px 10px 2px 14px;
      border-left: 2px solid #00bc8c44;
      border-top: 1px solid #333;
    }
    /* Master off: muted look only — category toggles stay clickable settings. */
    .ao-ach-sub--off {
      opacity: 0.75;
      border-left-color: #444;
    }
    .ao-switch-sm .ao-switch-title {
      font-weight: 500;
      font-size: 0.92em !important;
    }
    .ao-switch-sm .ao-switch-hint {
      font-size: 0.8em !important;
    }
    .ao-switch-sm .ao-switch-track {
      width: 36px;
      height: 20px;
    }
    .ao-switch-sm .ao-switch-knob {
      width: 16px;
      height: 16px;
    }
    .ao-switch-sm .ao-switch-input:checked + .ao-switch-track .ao-switch-knob {
      transform: translateX(16px);
    }
    details {
      display: block;
      width: 100%;
    }
    details.ao-advanced {
      margin-top: 14px;
      border-top: 1px solid #333;
      padding-top: 10px;
    }
    details.ao-advanced > summary {
      cursor: pointer;
      color: #00bc8c !important;
      font-weight: bold;
      list-style: none;
    }
    details.ao-advanced > summary::-webkit-details-marker {
      display: none;
    }
    details.ao-advanced > summary::before {
      content: '▸ ';
    }
    details.ao-advanced[open] > summary::before {
      content: '▾ ';
    }
    details > summary {
      color: #aaa !important;
      cursor: pointer;
    }
    .ao-hydrate {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 10px;
      padding: 8px 10px;
      background: #222;
      border: 1px solid #00bc8c55;
      border-radius: 4px;
      color: #ccc !important;
      font-size: 0.92em !important;
    }
    .ao-spinner {
      width: 14px;
      height: 14px;
      border: 2px solid #00bc8c44;
      border-top-color: #00bc8c;
      border-radius: 50%;
      animation: ao-spin 0.7s linear infinite;
      flex: 0 0 auto;
    }
    .ao-skel {
      display: block;
      height: 12px;
      margin: 8px 0;
      border-radius: 4px;
      background: linear-gradient(90deg, #2a2a2a 25%, #333 37%, #2a2a2a 63%);
      background-size: 400% 100%;
      animation: ao-skel 1.2s ease-in-out infinite;
    }
    @keyframes ao-spin {
      to {
        transform: rotate(360deg);
      }
    }
    @keyframes ao-skel {
      0% {
        background-position: 100% 0;
      }
      100% {
        background-position: 0 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .ao-spinner,
      .ao-skel {
        animation: none;
      }
      .ao-switch-track,
      .ao-switch-knob {
        transition: none;
      }
    }
  `;
}

export function buildModalShadowCss(): string {
  return buildPanelShadowCss("modal");
}

export function buildInlineShadowCss(): string {
  return buildPanelShadowCss("inline");
}

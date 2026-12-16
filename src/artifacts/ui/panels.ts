import {
  ensureAchievementSnapshot,
  isAchievementsPage,
  resolveAchievementsUrl,
  runDeferredHeavyAchievementAutomations,
  waitForAchievementsDocument,
} from '../../achievements/scraper';
import { areAchievementAutomationsEnabled } from '../../achievements/settings';
import {
  bindAchievementAutomationSwitches,
  bindAchievementHelperSwitch,
  bindAchievementOpenButtons,
  renderAchievementAutoControls,
  renderAchievementHelperSwitch,
  renderAchievementsControlBlock,
  renderAchievementsPanel,
} from '../../achievements/ui';
import { documentBody } from '../../pageGlobals';
import type { RankDecision } from '../../planner';
import {
  downloadBackupJson,
  exportBackup,
  importBackup,
  parseBackupPayload,
} from '../../storage/backup';
import { applyAsceCommunityHours } from '../asce';
import type { OptimizerResult } from '../optimizer';
import { isArtifactsShowroomPage, waitForShowroomDocument } from '../scraper';
import {
  areAccountActionsEnabled,
  areAchievementsEnabled,
  isAchievementsHelperFeatureEnabled,
} from '../settings';
import {
  listBattlePassClaimButtons,
  refreshSiteStateFromPage,
  saveSiteState,
  scrapeBattlePassFromDocument,
  waitForBattlePassDocument,
  waitForControlCenterDocument,
  watchArpLogPage,
  watchBattlePassPage,
  watchCommunityEventPage,
  watchControlCenterPage,
  watchGameVaultPage,
  watchMarketplaceFragmentsPage,
  watchSteamQuestDetailPage,
} from '../siteState';
import {
  battlePassClaimButtonLabel,
  shouldShowBattlePassClaimAll,
  shouldSkipArpInBattlePassClaimAll,
} from '../siteState/battlePass';
import { initTwitchQuestTitleInject } from '../twitch/titlesInject';
import {
  buildActionPlanDetailed,
  isKeepingCurrentLoadout,
  renderActionPlan,
} from './actionPlan';
import {
  bindDynamicBody,
  bindEquipTodoButtons,
  bindUpgradeButtons,
  confirmAndApplyCombo,
  confirmAndApplyLoadout,
  persistFormSettings,
  showLoadoutPreview,
} from './actions';
import {
  bindArtifactTips,
  hideArtifactTip,
  wrapArtifactNames,
} from './artifactTip';
import {
  bindClaimAllButtons,
  consumePendingBattlePassClaimAll,
} from './battlePassClaim';
import { didConfirmAoDialog, showAoAlert, showAoToast } from './dialog';
import {
  armAutoEquipFromPaintedGather,
  gatherData,
  gatheredCache,
  hydrateGatheredData,
  isControlCenterPage,
  isSiteStatePage,
  requiresBackgroundHydrate,
  requiresSeasonChangeHydrate,
  warmNotificationSchedule,
  type GatheredData,
} from './gather';
import { comboLabel, escapeHtml } from './loadoutPlan';
import {
  bindVaultDiscountActions,
  renderBreakdown,
  renderCooldownBlock,
  renderCredits,
  renderHydrateBanner,
  renderModalSkeleton,
  renderPanelError,
  renderPanelSkeleton,
  renderResultBody,
  renderSectionDivider,
  renderVaultDiscountBlock,
  supplementalNotes,
} from './render';
import {
  ACH_PANEL_ID,
  BACKDROP_ID,
  BP_CLAIM_BAR_ID,
  CC_PANEL_ID,
  INLINE_ID,
  MODAL_ID,
  applyOpaqueBackdropChrome,
  applyOpaqueModalChrome,
  buildInlineShadowCss,
  buildModalShadowCss,
  ensureOptimizerStyles,
} from './styles';
import { bindOpenTwitchButtons } from './twitchPick';

function ensureOptimizerBackdrop(): HTMLElement {
  let backdrop = document.querySelector<HTMLElement>(`#${BACKDROP_ID}`);
  if (!backdrop) {
    backdrop = document.createElement('div');
    backdrop.id = BACKDROP_ID;
    backdrop.style.setProperty('display', 'none', 'important');
    applyOpaqueBackdropChrome(backdrop);
    backdrop.addEventListener('click', () => {
      setOptimizerModalOpen(false);
    });
    document.body.append(backdrop);
  }
  return backdrop;
}

function setOptimizerModalOpen(isOpen: boolean): void {
  const modal = document.querySelector<HTMLElement>(`#${MODAL_ID}`);
  const backdrop = ensureOptimizerBackdrop();
  if (!modal) {
    backdrop.style.setProperty('display', 'none', 'important');
    return;
  }
  modal.hidden = !isOpen;
  if (isOpen) {
    applyOpaqueModalChrome(modal);
    applyOpaqueBackdropChrome(backdrop);
    modal.style.setProperty('display', 'block', 'important');
    backdrop.style.setProperty('display', 'block', 'important');
  } else {
    modal.style.setProperty('display', 'none', 'important');
    backdrop.style.setProperty('display', 'none', 'important');
    hideArtifactTip();
  }
}

interface RefreshViewOptions {
  remote?: boolean;
  /**
  Re-read the live page and await ASCE. Does not write Advanced settings —
  Save does that. On Control Center, skips a forced remote event-page fetch.
  */
  force?: boolean;
  /**
  Write Advanced form fields to GM before gathering (Save only).
  */
  persist?: boolean;
}

type OptimizerModal = HTMLElement & {
  __aoRefresh?: (options?: RefreshViewOptions) => Promise<void>;
};

function panelTree(root: HTMLElement): ParentNode {
  return root.shadowRoot ?? root;
}

function modalTree(modal: HTMLElement): ParentNode {
  return panelTree(modal);
}

/**
Prefer a non-link insertion point so site link styles cannot leak in.
*/
function resolveShowroomInsertTarget():
  | {
      parent: Element;
      before: ChildNode | undefined;
    }
  | undefined {
  const fragments = [...document.querySelectorAll('div, p, span')].find(
    (element) => /^Fragments:\s*\d+/i.test(element.textContent.trim()),
  );
  let target: Element | undefined =
    fragments ?? document.querySelector('#weapon-section') ?? undefined;
  if (!target) {
    return undefined;
  }
  const link = target.closest('a');
  if (link) {
    target = link;
  }
  const parent = target.parentElement;
  return parent
    ? { parent, before: target.nextSibling ?? undefined }
    : undefined;
}

async function pickAndImportBackup(
  afterImport: () => Promise<void>,
): Promise<void> {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  const file = await new Promise<File | undefined>((resolve) => {
    let isSettled = false;
    const finish = (picked: File | undefined): void => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      removeEventListener('focus', onWindowFocus);
      resolve(picked);
    };
    const onWindowFocus = (): void => {
      // File dialog closed without change (cancel) — settle after focus returns.
      setTimeout(() => {
        finish(input.files?.[0]);
      }, 300);
    };
    input.addEventListener(
      'change',
      () => {
        finish(input.files?.[0]);
      },
      { once: true },
    );
    addEventListener('focus', onWindowFocus, { once: true });
    input.click();
  });
  if (!file) {
    return;
  }

  let text: string;
  try {
    text = await file.text();
  } catch (error) {
    await showAoAlert(
      `Could not read file: ${error instanceof Error ? error.message : String(error)}`,
      'Import failed',
    );
    return;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    await showAoAlert('Backup file is not valid JSON.', 'Import failed');
    return;
  }

  let backup;
  try {
    backup = parseBackupPayload(payload);
  } catch (error) {
    await showAoAlert(
      error instanceof Error ? error.message : String(error),
      'Import failed',
    );
    return;
  }

  const isConfirmed = await didConfirmAoDialog(
    'Import slot cooldowns and settings from this backup?\n\nTwitch login, notification history, and scrape caches are not included. Prefer Account actions / automations on one PC at a time.',
    {
      title: 'Import backup',
      confirmLabel: 'Import',
      detailBox: {
        title: 'Backup',
        lines: [
          `Exported ${backup.exportedAt}`,
          `From version ${backup.appVersion}`,
          `Keys: ${Object.keys(backup.values).join(', ') || '(none)'}`,
        ],
      },
    },
  );
  if (!isConfirmed) {
    return;
  }

  try {
    const result = await importBackup(backup);
    showAoToast(
      result.appliedKeys.length > 0
        ? `Imported ${String(result.appliedKeys.length)} setting group(s).`
        : 'Backup had nothing to apply.',
    );
    await afterImport();
  } catch (error) {
    console.error('[AWA Toolkit] Import failed:', error);
    await showAoAlert(
      `Could not import backup: ${error instanceof Error ? error.message : String(error)}`,
      'Import failed',
    );
  }
}

function bindModalEvents(
  modal: OptimizerModal,
  initial: Awaited<ReturnType<typeof gatherData>>,
): void {
  let cache = initial;
  const tree = (): ParentNode => modalTree(modal);
  bindArtifactTips(modal.shadowRoot ?? modal);

  const paint = (
    data: Awaited<ReturnType<typeof gatherData>>,
    options: { isHydrating?: boolean } = {},
  ): void => {
    cache = data;
    const credits = tree().querySelector('.ao-credit');
    if (credits) {
      credits.outerHTML = renderCredits({
        ...(cache.asceUpdatedAt !== undefined && {
          asceUpdatedAt: cache.asceUpdatedAt,
        }),
      });
    }
    const body = tree().querySelector('#ao-body');
    if (!body) {
      return;
    }
    hideArtifactTip();
    body.innerHTML = renderResultBody(
      cache.result,
      cache.snapshot,
      cache.settings,
      cache.siteState,
      {
        isHydrating: options.isHydrating === true,
        achievements: cache.achievements,
        achievementSettings: cache.achievementSettings,
        achievementCooldowns: cache.achievementCooldowns,
      },
    );
    const equipButton = tree().querySelector('#ao-equip');
    if (equipButton instanceof HTMLButtonElement) {
      equipButton.hidden = !areAccountActionsEnabled(cache.settings);
    }
    bindDynamicBody(body as HTMLElement, () => refreshView());
  };

  const refreshView = async (options?: RefreshViewOptions): Promise<void> => {
    const isRemote = options?.remote ?? true;
    const isForce = options?.force ?? false;
    if (options?.persist === true) {
      await persistFormSettings(tree());
    }
    const cached = await gatherData({ remote: false });
    const shouldHydrate =
      isRemote &&
      (isForce ||
        requiresBackgroundHydrate(cached, { force: isForce }) ||
        (await requiresSeasonChangeHydrate(cached.siteState)));
    paint(cached, { isHydrating: shouldHydrate });
    scheduleHeavyAchievementAutomations(isForce);
    if (!shouldHydrate) {
      armAutoEquipFromPaintedGather(cached);
      return;
    }
    const hydrated = await hydrateGatheredData({ force: isForce });
    paint(hydrated, {
      isHydrating: false,
    });
    armAutoEquipFromPaintedGather(hydrated);
    syncControlCenterFromGathered();
  };

  tree()
    .querySelector('#ao-close')
    ?.addEventListener('click', () => {
      setOptimizerModalOpen(false);
    });

  tree()
    .querySelector('#ao-save')
    ?.addEventListener('click', () => {
      void (async () => {
        await persistFormSettings(tree());
        await refreshView({ persist: false });
        showAoToast('Settings saved.');
      })();
    });

  tree()
    .querySelector('#ao-export')
    ?.addEventListener('click', () => {
      void (async () => {
        try {
          const backup = await exportBackup();
          downloadBackupJson(backup);
          showAoToast('Backup downloaded.');
        } catch (error) {
          console.error('[AWA Toolkit] Export failed:', error);
          await showAoAlert(
            `Could not export backup: ${error instanceof Error ? error.message : String(error)}`,
            'Export failed',
          );
        }
      })();
    });

  tree()
    .querySelector('#ao-import')
    ?.addEventListener('click', () => {
      void pickAndImportBackup(async () => {
        await refreshView({ force: true });
      });
    });

  tree()
    .querySelector('#ao-equip')
    ?.addEventListener('click', () => {
      void confirmAndApplyLoadout(cache.result, cache.settings);
    });

  tree()
    .querySelector('#ao-refresh')
    ?.addEventListener('click', () => {
      void refreshView({ force: true });
    });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.hidden) {
      setOptimizerModalOpen(false);
    }
  });

  const isInitialHydrating = requiresBackgroundHydrate(initial);
  paint(initial, {
    isHydrating: isInitialHydrating,
  });
  if (!isInitialHydrating) {
    armAutoEquipFromPaintedGather(initial);
  }
  modal.__aoRefresh = refreshView;
}

/**
Drop any leftover dialog from older script versions (light DOM without shadow).
*/
function destroyOptimizerModal(): void {
  document.querySelector(`#${MODAL_ID}`)?.remove();
  document.querySelector(`#${BACKDROP_ID}`)?.remove();
}

/**
Prepare styles only. The dialog DOM is created the first time it is opened
so a failed stylesheet can never leave a visible overlay on page load.
*/
export function createOptimizerModal(): void {
  destroyOptimizerModal();
  ensureOptimizerStyles();
}

async function openOptimizerModal(): Promise<void> {
  ensureOptimizerStyles();
  let modal =
    document.querySelector<OptimizerModal>(`#${MODAL_ID}`) ?? undefined;
  // Recreate if this is a stale pre-shadow modal from a hot-updated userscript.
  if (modal && !modal.shadowRoot) {
    modal.remove();
    modal = undefined;
  }
  const isNew = !modal;
  if (!modal) {
    const shell = document.createElement('div') as OptimizerModal;
    shell.id = MODAL_ID;
    shell.setAttribute('role', 'dialog');
    shell.setAttribute('aria-modal', 'true');
    shell.setAttribute('aria-labelledby', 'ao-title');
    shell.hidden = true;
    const shadow = shell.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>${buildModalShadowCss()}</style>
      <div class="ao-panel">
        <div class="ao-title" id="ao-title">AWA Toolkit</div>
        ${renderCredits()}
        <div id="ao-body">
          ${renderModalSkeleton()}
        </div>
        <div class="ao-actions">
          <button type="button" id="ao-equip" hidden>Equip Recommended</button>
          <button type="button" id="ao-refresh" class="ao-secondary">Refresh</button>
          <button type="button" id="ao-save" class="ao-secondary">Save Settings</button>
          <span class="ao-actions-sep" aria-hidden="true"></span>
          <button type="button" id="ao-export" class="ao-secondary" title="Download cooldowns and settings for another computer">Export</button>
          <button type="button" id="ao-import" class="ao-secondary" title="Import cooldowns and settings from a backup file">Import</button>
          <button type="button" id="ao-close" class="ao-danger">Close</button>
        </div>
      </div>
    `;
    document.body.append(shell);
    modal = shell;
  }

  setOptimizerModalOpen(true);
  if (isNew) {
    const cached =
      gatheredCache.current ?? (await gatherData({ remote: false }));
    bindModalEvents(modal, cached);
  }
  const shouldHydrate =
    gatheredCache.current !== undefined &&
    (requiresBackgroundHydrate(gatheredCache.current) ||
      (await requiresSeasonChangeHydrate(gatheredCache.current.siteState)));
  if (shouldHydrate || !isNew) {
    void modal.__aoRefresh?.({ remote: shouldHydrate || !isNew });
  }
}

export function addOptimizerMenuButton(): void {
  const menuList = document.querySelector<HTMLElement>(
    '.nav-item-mus .dropdown-menu.dropdown-menu-end',
  );
  if (!menuList || menuList.querySelector('[data-ao-menu]')) {
    return;
  }
  const item = document.createElement('a');
  item.className = 'dropdown-item';
  item.href = '#';
  item.dataset.aoMenu = '1';
  item.textContent = 'Artifact Optimizer';
  item.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    void openOptimizerModal();
  });
  menuList.insertBefore(item, menuList.lastElementChild);
}

function watchOptimizerMenuButton(): void {
  addOptimizerMenuButton();
  if (document.documentElement.dataset.aoMenuWatch === '1') {
    return;
  }
  document.documentElement.dataset.aoMenuWatch = '1';
  const observer = new MutationObserver(() => {
    if (!document.querySelector('[data-ao-menu]')) {
      addOptimizerMenuButton();
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

function parkElement(element: HTMLElement): void {
  const parent = documentBody() ?? document.documentElement;
  if (element.parentElement !== parent) {
    parent.prepend(element);
  }
}

function findControlCenterMount(): HTMLElement | undefined {
  return (
    document.querySelector<HTMLElement>('.container.account.has-fixed-menu') ??
    document.querySelector<HTMLElement>('main .container.account') ??
    document.querySelector<HTMLElement>('main') ??
    undefined
  );
}

function insertControlCenterHost(panel: HTMLElement): void {
  const container = findControlCenterMount();
  if (container) {
    if (panel.parentElement !== container) {
      container.prepend(panel);
    }
    // Keep the achievements sibling directly under the ARP panel.
    const ach = document.querySelector<HTMLElement>(`#${ACH_PANEL_ID}`);
    if (ach && ach.previousElementSibling !== panel) {
      panel.after(ach);
    }
    return;
  }
  parkElement(panel);
}

/**
Mount the Control Center achievements panel as its own `ao-panel` host
immediately below the ARP panel.
*/
function insertControlCenterAchievementsHost(panel: HTMLElement): void {
  const arp = document.querySelector<HTMLElement>(`#${CC_PANEL_ID}`);
  if (arp?.isConnected) {
    if (panel.previousElementSibling !== arp) {
      arp.after(panel);
    }
    return;
  }
  const container = findControlCenterMount();
  if (container) {
    if (panel.parentElement !== container) {
      container.prepend(panel);
    }
    return;
  }
  parkElement(panel);
}

function watchControlCenterAchievementsHost(panel: HTMLElement): void {
  insertControlCenterAchievementsHost(panel);
  if (panel.dataset.aoHostWatch === '1') {
    return;
  }
  panel.dataset.aoHostWatch = '1';
  const observer = new MutationObserver(() => {
    if (!panel.isConnected) {
      insertControlCenterAchievementsHost(panel);
      return;
    }
    const arp = document.querySelector<HTMLElement>(`#${CC_PANEL_ID}`);
    if (arp?.isConnected && panel.previousElementSibling !== arp) {
      insertControlCenterAchievementsHost(panel);
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

function watchControlCenterHost(panel: HTMLElement): void {
  insertControlCenterHost(panel);
  if (panel.dataset.aoHostWatch === '1') {
    return;
  }
  panel.dataset.aoHostWatch = '1';
  const observer = new MutationObserver(() => {
    if (!panel.isConnected) {
      insertControlCenterHost(panel);
      return;
    }
    const mount = findControlCenterMount();
    if (mount && panel.parentElement !== mount && !panel.contains(mount)) {
      insertControlCenterHost(panel);
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

function insertShowroomHost(panel: HTMLElement): void {
  const insert = resolveShowroomInsertTarget();
  if (!insert) {
    parkElement(panel);
    return;
  }
  if (panel.parentNode !== insert.parent) {
    if (insert.before) {
      insert.parent.insertBefore(panel, insert.before);
    } else {
      insert.parent.append(panel);
    }
  }
}

function watchShowroomHost(panel: HTMLElement): void {
  insertShowroomHost(panel);
  if (panel.dataset.aoHostWatch === '1') {
    return;
  }
  panel.dataset.aoHostWatch = '1';
  const observer = new MutationObserver(() => {
    if (!panel.isConnected) {
      insertShowroomHost(panel);
      return;
    }
    const parent = panel.parentElement;
    const isParked =
      parent === document.body || parent === document.documentElement;
    if (isParked) {
      insertShowroomHost(panel);
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

function findAchievementsMount(): HTMLElement | undefined {
  return (
    document.querySelector<HTMLElement>('main.flex-shrink-0 > .container') ??
    document.querySelector<HTMLElement>('main > .container') ??
    undefined
  );
}

async function waitForAchievementsMount(): Promise<void> {
  if (findAchievementsMount()) {
    return;
  }
  await new Promise<void>((resolve) => {
    let isSettled = false;
    const observer = new MutationObserver(() => {
      if (findAchievementsMount()) {
        finish();
      }
    });
    const timer = setTimeout(finish, 12_000);
    function finish(): void {
      if (isSettled) {
        return;
      }
      isSettled = true;
      observer.disconnect();
      clearTimeout(timer);
      resolve();
    }
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });
}

function insertAchievementsHost(panel: HTMLElement): void {
  const container = findAchievementsMount();
  if (container) {
    if (panel.parentElement !== container) {
      container.prepend(panel);
    }
    return;
  }
  insertControlCenterHost(panel);
}

function watchAchievementsHost(panel: HTMLElement): void {
  insertAchievementsHost(panel);
  if (panel.dataset.aoHostWatch === '1') {
    return;
  }
  panel.dataset.aoHostWatch = '1';
  const observer = new MutationObserver(() => {
    if (!panel.isConnected) {
      insertAchievementsHost(panel);
      return;
    }
    const mount = findAchievementsMount();
    if (mount && panel.parentElement !== mount && !panel.contains(mount)) {
      insertAchievementsHost(panel);
      return;
    }
    const parent = panel.parentElement;
    const isParked =
      parent === document.body || parent === document.documentElement;
    if (isParked) {
      insertAchievementsHost(panel);
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

function mountInlinePanelShadow(
  host: HTMLElement,
  bodyHtml: string,
): ShadowRoot {
  // Recreate if this is a stale pre-shadow panel from a hot-updated userscript.
  if (host.shadowRoot) {
    host.shadowRoot.replaceChildren();
  }
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>${buildInlineShadowCss()}</style>
    <div class="ao-panel">
      ${bodyHtml}
    </div>
    `;
  bindArtifactTips(shadow);
  return shadow;
}

function replaceInlinePanelBody(panel: HTMLElement, bodyHtml: string): void {
  const box = panelTree(panel).querySelector('.ao-panel');
  if (box) {
    hideArtifactTip();
    box.innerHTML = bodyHtml;
    return;
  }
  mountInlinePanelShadow(panel, bodyHtml);
}

function bumpPanelGeneration(panel: HTMLElement): number {
  const generation = Number(panel.dataset.aoGen ?? '0') + 1;
  panel.dataset.aoGen = String(generation);
  return generation;
}

function isPanelGenerationCurrent(
  panel: HTMLElement,
  generation: number,
): boolean {
  return panel.isConnected && panel.dataset.aoGen === String(generation);
}

function compactLoadoutSummary(data: GatheredData): {
  todos: ReturnType<typeof buildActionPlanDetailed>['todos'];
  trace: RankDecision[];
  combo: OptimizerResult['best'];
  label: 'Currently equipped' | 'Recommended';
  hideRecommendedEquip: boolean;
} {
  const { todos, trace } = buildActionPlanDetailed(
    data.result,
    data.settings,
    data.siteState,
    data.nowMs,
  );
  const isHideRecommendedEquip =
    isKeepingCurrentLoadout(todos) && Boolean(data.result.current);
  return {
    todos,
    trace,
    combo: isHideRecommendedEquip ? data.result.current : data.result.best,
    label: isHideRecommendedEquip ? 'Currently equipped' : 'Recommended',
    hideRecommendedEquip: isHideRecommendedEquip,
  };
}

function renderShowroomPanelBody(
  data: GatheredData,
  options: { isHydrating?: boolean } = {},
): string {
  const hydrateBanner = options.isHydrating
    ? renderHydrateBanner('Updating in the background…')
    : '';
  const summary = compactLoadoutSummary(data);
  return `
    <div class="ao-heading">Artifact Optimizer</div>
    ${renderCredits({
      compact: true,
      ...(data.asceUpdatedAt !== undefined && {
        asceUpdatedAt: data.asceUpdatedAt,
      }),
    })}
    ${hydrateBanner}
    <div class="ao-row"><strong>${summary.label}:</strong> ${wrapArtifactNames(comboLabel(summary.combo))}</div>
    ${renderBreakdown(summary.combo)}
    ${renderVaultDiscountBlock(data.result)}
    ${renderShowroomEquipActions(data.result, {
      hideRecommendedEquip: summary.hideRecommendedEquip,
      allowAccountActions: areAccountActionsEnabled(data.settings),
    })}
  `;
}

function compactClaimAllBpButton(data: GatheredData): string {
  const shouldWait = data.result.deferBattlePassClaims === true;
  if (!shouldShowBattlePassClaimAll(data.siteState.battlePass, shouldWait)) {
    return '';
  }
  const shouldSkipArpBoosts = shouldSkipArpInBattlePassClaimAll(
    data.siteState.battlePass,
    shouldWait,
  );
  const skipArp = shouldSkipArpBoosts ? ' data-skip-arp="1"' : '';
  const title = shouldSkipArpBoosts
    ? ' title="Claims cosmetics/fragments only — leaves ARP Boosts until All-ARP% is equipped"'
    : '';
  return `<button type="button" class="ao-claim-btn ao-secondary"${skipArp}${title}>${battlePassClaimButtonLabel(shouldSkipArpBoosts, { compact: true })}</button>`;
}

function renderControlCenterPanelBody(
  data: GatheredData,
  options: { isHydrating?: boolean } = {},
): string {
  const hydrateBanner = options.isHydrating
    ? renderHydrateBanner('Updating in the background…')
    : '';
  const summary = compactLoadoutSummary(data);
  const areActionsEnabled = areAccountActionsEnabled(data.settings);
  const equipButton =
    areActionsEnabled && !summary.hideRecommendedEquip
      ? '<button type="button" id="ao-cc-equip">Equip Recommended</button>'
      : '';
  const allArpButton =
    areActionsEnabled &&
    data.result.allArpLoadout &&
    (data.result.current?.allArpPct ?? 0) <= 0
      ? '<button type="button" id="ao-cc-equip-allarp" class="ao-secondary">Equip All-ARP%</button>'
      : '';
  const claimBpButton = areActionsEnabled ? compactClaimAllBpButton(data) : '';
  const actionsOffNote = areActionsEnabled
    ? ''
    : '<div class="ao-muted">Account actions are off — enable in Open Full Panel.</div>';
  return `
    <div class="ao-heading">Artifact Optimizer</div>
    ${renderCredits({
      compact: true,
      ...(data.asceUpdatedAt !== undefined && {
        asceUpdatedAt: data.asceUpdatedAt,
      }),
    })}
    ${hydrateBanner}
    ${renderActionPlan(summary.todos, { allowAccountActions: areActionsEnabled, trace: summary.trace })}
    ${renderSectionDivider()}
    <div class="ao-row"><strong>${summary.label}:</strong> ${wrapArtifactNames(comboLabel(summary.combo))}</div>
    ${renderBreakdown(summary.combo)}
    ${renderCooldownBlock(data.settings, data.snapshot?.slotLocks)}
    ${renderVaultDiscountBlock(data.result)}
    ${supplementalNotes(data.result.notes)
      .map((note) => `<div class="ao-note">${wrapArtifactNames(note)}</div>`)
      .join('')}
    ${actionsOffNote}
    <div class="ao-actions">
      ${equipButton}
      ${allArpButton}
      ${
        equipButton || allArpButton
          ? '<span class="ao-actions-sep" aria-hidden="true"></span>'
          : ''
      }
      ${claimBpButton}
      <button type="button" id="ao-cc-open" class="ao-secondary">Open Full Panel</button>
      <button type="button" id="ao-cc-artifacts" class="ao-secondary">Go to Artifacts</button>
      <button type="button" id="ao-cc-refresh" class="ao-secondary">Refresh</button>
    </div>
  `;
}

function ensureControlCenterHost(): HTMLElement {
  const existing = document.querySelector<HTMLElement>(`#${CC_PANEL_ID}`);
  if (existing) {
    watchControlCenterHost(existing);
    return existing;
  }
  const panel = document.createElement('div');
  panel.id = CC_PANEL_ID;
  mountInlinePanelShadow(panel, renderPanelSkeleton());
  watchControlCenterHost(panel);
  return panel;
}

function ensureShowroomHost(): HTMLElement {
  const existing = document.querySelector<HTMLElement>(`#${INLINE_ID}`);
  if (existing) {
    watchShowroomHost(existing);
    return existing;
  }
  const panel = document.createElement('div');
  panel.id = INLINE_ID;
  mountInlinePanelShadow(panel, renderPanelSkeleton());
  watchShowroomHost(panel);
  return panel;
}

async function refreshPanelFromLivePage(
  panel: HTMLElement,
  generation: number,
  paint: (data: GatheredData, isHydrating: boolean) => void,
): Promise<void> {
  if (isControlCenterPage()) {
    await waitForControlCenterDocument();
    if (!isPanelGenerationCurrent(panel, generation)) {
      return;
    }
    insertControlCenterHost(panel);
  } else if (isArtifactsShowroomPage()) {
    await waitForShowroomDocument();
    if (!isPanelGenerationCurrent(panel, generation)) {
      return;
    }
    insertShowroomHost(panel);
  } else if (isAchievementsPage()) {
    await waitForAchievementsDocument();
    await waitForAchievementsMount();
    if (!isPanelGenerationCurrent(panel, generation)) {
      return;
    }
    insertAchievementsHost(panel);
  } else {
    return;
  }
  const live = await gatherData({ remote: false });
  if (!isPanelGenerationCurrent(panel, generation)) {
    return;
  }
  paint(live, false);
}

function formatPanelLoadError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function scheduleHeavyAchievementAutomations(isForce: boolean): void {
  // Background only: does not block paint and does not rewrite the panel
  // (toasts from watch/read/relay are the sole UI).
  void runDeferredHeavyAchievementAutomations({ isForce }).catch(
    (error: unknown) => {
      console.warn('[Achievements] deferred heavy automations failed', error);
    },
  );
}

async function fillPanelFromCacheThenHydrate(
  panel: HTMLElement,
  generation: number,
  paint: (data: GatheredData, isHydrating: boolean) => void,
  options: { force?: boolean } = {},
): Promise<void> {
  try {
    const isForce = options.force === true;

    // Force Refresh: skip the stale cache paint so lock icons from Showroom
    // replace GM leftovers in one shot. Equip only after the hydrated paint.
    if (isForce) {
      const cached =
        gatheredCache.current ?? (await gatherData({ remote: false }));
      if (!isPanelGenerationCurrent(panel, generation)) {
        return;
      }
      paint(cached, true);
      scheduleHeavyAchievementAutomations(true);
      const hydrated = await hydrateGatheredData({ force: true });
      if (!isPanelGenerationCurrent(panel, generation)) {
        return;
      }
      paint(hydrated, false);
      armAutoEquipFromPaintedGather(hydrated);
      return;
    }

    const cached = await gatherData({ remote: false });
    if (!isPanelGenerationCurrent(panel, generation)) {
      return;
    }
    const shouldHydrate =
      requiresBackgroundHydrate(cached, options) ||
      (await requiresSeasonChangeHydrate(cached.siteState));
    paint(cached, shouldHydrate);
    scheduleHeavyAchievementAutomations(false);

    // Control Center / Showroom are already open — scrape them on every load
    // even when other resources are still within TTL. Waiting for a 6h
    // Showroom/ARP-log hydrate left Watch Twitch up while this page already
    // said Complete / Max Cap Reached.
    let liveSettled: GatheredData | undefined;
    await refreshPanelFromLivePage(panel, generation, (data, isHydrating) => {
      paint(data, shouldHydrate || isHydrating);
      if (!shouldHydrate && !isHydrating) {
        liveSettled = data;
      }
    });
    if (!shouldHydrate) {
      armAutoEquipFromPaintedGather(liveSettled ?? cached);
      return;
    }
    const hydrated = await hydrateGatheredData(options);
    if (!isPanelGenerationCurrent(panel, generation)) {
      return;
    }
    paint(hydrated, false);
    armAutoEquipFromPaintedGather(hydrated);
  } catch (error) {
    console.error('[AWA Toolkit] Failed to load recommendations', error);
    if (!isPanelGenerationCurrent(panel, generation)) {
      return;
    }
    replaceInlinePanelBody(
      panel,
      renderPanelError(formatPanelLoadError(error)),
    );
  }
}

function renderShowroomLoadoutButton(options: {
  id: string;
  role: string;
  combo: OptimizerResult['best'] | undefined;
  allowAccountActions: boolean;
  isPrimary?: boolean;
}): string {
  if (!options.combo) {
    return '';
  }
  const names = comboLabel(options.combo);
  if (options.allowAccountActions) {
    const className = options.isPrimary === true ? '' : ' class="ao-secondary"';
    return `<button type="button" id="${options.id}"${className} title="${escapeHtml(names)}">Equip ${escapeHtml(options.role)}</button>`;
  }
  return `<button type="button" id="${options.id}" class="ao-secondary ao-loadout-preview">${escapeHtml(options.role)}: ${wrapArtifactNames(names)}</button>`;
}

function renderShowroomEquipActions(
  result: OptimizerResult,
  options: {
    hideRecommendedEquip?: boolean;
    allowAccountActions?: boolean;
  } = {},
): string {
  const areActionsEnabled = options.allowAccountActions === true;
  const recommended = options.hideRecommendedEquip
    ? ''
    : renderShowroomLoadoutButton({
        id: 'ao-inline-equip',
        role: 'Recommended',
        combo: result.best,
        allowAccountActions: areActionsEnabled,
        isPrimary: true,
      });
  const allArp = renderShowroomLoadoutButton({
    id: 'ao-inline-equip-allarp',
    role: 'All-ARP%',
    combo: result.allArpLoadout,
    allowAccountActions: areActionsEnabled,
  });
  const monthlyMeta = renderShowroomLoadoutButton({
    id: 'ao-inline-equip-monthly',
    role: 'Monthly META',
    combo: result.monthlyMetaLoadout,
    allowAccountActions: areActionsEnabled,
  });
  const market = renderShowroomLoadoutButton({
    id: 'ao-inline-equip-market',
    role: 'Market Discount',
    combo: result.marketDiscountLoadout,
    allowAccountActions: areActionsEnabled,
  });
  const isLoadoutButtons = [recommended, allArp, monthlyMeta, market].some(
    (html) => html.length > 0,
  );
  const separator = isLoadoutButtons
    ? '<span class="ao-actions-sep" aria-hidden="true"></span>'
    : '';
  return `
    <div class="ao-actions">
      ${recommended}
      ${allArp}
      ${monthlyMeta}
      ${market}
      ${separator}
      <button type="button" id="ao-inline-open" class="ao-secondary">Open Full Panel</button>
    </div>
  `;
}

export async function injectShowroomPanel(
  options: { force?: boolean } = {},
): Promise<void> {
  if (!isArtifactsShowroomPage()) {
    return;
  }
  ensureOptimizerStyles();
  const panel = ensureShowroomHost();
  if (panel.dataset.aoReady === '1' && options.force !== true) {
    return;
  }
  const generation = bumpPanelGeneration(panel);

  const paint = (data: GatheredData, isHydrating: boolean): void => {
    replaceInlinePanelBody(
      panel,
      renderShowroomPanelBody(data, { isHydrating }),
    );
    bindShowroomPanelActions(panel, data);
    bindVaultDiscountActions(panelTree(panel), () => {
      void injectShowroomPanel({ force: true });
    });
  };

  await fillPanelFromCacheThenHydrate(panel, generation, paint, options);
  if (isPanelGenerationCurrent(panel, generation)) {
    panel.dataset.aoReady = '1';
  }
}

function paintControlCenterPanel(
  panel: HTMLElement,
  data: GatheredData,
  isHydrating: boolean,
): void {
  replaceInlinePanelBody(
    panel,
    renderControlCenterPanelBody(data, { isHydrating }),
  );
  const tree = panelTree(panel);
  bindInlinePanelActions(panel, data, {
    equipId: 'ao-cc-equip',
    openId: 'ao-cc-open',
  });
  bindEquipTodoButtons(tree, data.result, data.settings);
  tree.querySelector('#ao-cc-equip-allarp')?.addEventListener('click', () => {
    void confirmAndApplyCombo(
      data.result.allArpLoadout,
      data.result.current,
      data.settings,
      'All-ARP%',
      { result: data.result },
    );
  });
  // No-op: handleUpgradeClick already force-reinjects this same panel after
  // onChanged resolves, so refreshing it here too would just double-fetch.
  bindUpgradeButtons(tree, () => Promise.resolve());
  bindClaimAllButtons(tree);
  bindOpenTwitchButtons(tree);
  bindVaultDiscountActions(tree, () => {
    void injectControlCenterPanel({ force: true });
  });
  tree.querySelector('#ao-cc-artifacts')?.addEventListener('click', () => {
    location.assign('/user-artifacts-room');
  });
  tree.querySelector('#ao-cc-refresh')?.addEventListener('click', () => {
    void injectControlCenterPanel({ force: true });
  });
}

function ensureControlCenterAchievementsHost(
  isHelperEnabled = false,
): HTMLElement | undefined {
  if (!isAchievementsHelperFeatureEnabled || !isHelperEnabled) {
    document.querySelector(`#${ACH_PANEL_ID}`)?.remove();
    return undefined;
  }
  const existing = document.querySelector<HTMLElement>(`#${ACH_PANEL_ID}`);
  if (existing) {
    watchControlCenterAchievementsHost(existing);
    return existing;
  }
  const panel = document.createElement('div');
  panel.id = ACH_PANEL_ID;
  mountInlinePanelShadow(panel, renderPanelSkeleton('Loading achievements…'));
  watchControlCenterAchievementsHost(panel);
  return panel;
}

function renderControlCenterAchievementsBody(
  data: GatheredData,
  options: { isHydrating?: boolean } = {},
): string {
  if (!areAchievementsEnabled(data.settings)) {
    return '';
  }
  const hydrateBanner = options.isHydrating
    ? renderHydrateBanner('Updating in the background…')
    : '';
  const list = renderAchievementsControlBlock({
    isHelperEnabled: true,
    snapshot: data.achievements,
    settings: data.achievementSettings,
    cooldowns: data.achievementCooldowns,
  });
  return `
    ${hydrateBanner}
    ${list}
    <div class="ao-actions">
      <button type="button" id="ao-cc-achievements" class="ao-secondary">Go to Achievements</button>
      <button type="button" id="ao-cc-ach-refresh" class="ao-secondary">Refresh</button>
    </div>
  `;
}

/**
Force-refresh achievement progress (and re-paint Control Center panels).
*/
async function refreshControlCenterAchievements(): Promise<void> {
  await ensureAchievementSnapshot({ force: true, isUserRefresh: true });
  await injectControlCenterPanel({ force: true });
}

function paintControlCenterAchievementsPanel(
  panel: HTMLElement,
  data: GatheredData,
  isHydrating: boolean,
): void {
  if (!areAchievementsEnabled(data.settings)) {
    panel.remove();
    return;
  }
  replaceInlinePanelBody(
    panel,
    renderControlCenterAchievementsBody(data, { isHydrating }),
  );
  const tree = panelTree(panel);
  bindAchievementOpenButtons(tree, refreshControlCenterAchievements);
  tree.querySelector('#ao-cc-achievements')?.addEventListener('click', () => {
    const href = resolveAchievementsUrl(data.achievements?.username);
    if (!href) {
      showAoToast(
        'Open your profile achievements once so we know your username.',
      );
      return;
    }
    location.assign(href);
  });
  tree.querySelector('#ao-cc-ach-refresh')?.addEventListener('click', () => {
    void refreshControlCenterAchievements();
  });
}

function syncControlCenterFromGathered(): void {
  if (!isControlCenterPage() || !gatheredCache.current) {
    return;
  }
  const panel = document.querySelector<HTMLElement>(`#${CC_PANEL_ID}`);
  if (!panel?.shadowRoot) {
    return;
  }
  const data = gatheredCache.current;
  paintControlCenterPanel(panel, data, false);
  const achPanel = ensureControlCenterAchievementsHost(
    areAchievementsEnabled(data.settings),
  );
  if (achPanel?.shadowRoot) {
    paintControlCenterAchievementsPanel(achPanel, data, false);
  }
}

export async function injectControlCenterPanel(
  options: { force?: boolean } = {},
): Promise<void> {
  if (!isControlCenterPage()) {
    return;
  }
  ensureOptimizerStyles();
  const panel = ensureControlCenterHost();
  if (panel.dataset.aoReady === '1' && options.force !== true) {
    return;
  }
  const generation = bumpPanelGeneration(panel);

  const paint = (data: GatheredData, isHydrating: boolean): void => {
    paintControlCenterPanel(panel, data, isHydrating);
    if (!isPanelGenerationCurrent(panel, generation)) {
      return;
    }
    const achPanel = ensureControlCenterAchievementsHost(
      areAchievementsEnabled(data.settings),
    );
    if (!achPanel) {
      return;
    }
    paintControlCenterAchievementsPanel(achPanel, data, isHydrating);
    achPanel.dataset.aoReady = '1';
  };

  await fillPanelFromCacheThenHydrate(panel, generation, paint, options);
  if (!isPanelGenerationCurrent(panel, generation)) {
    return;
  }
  panel.dataset.aoReady = '1';
}

/**
Re-paint from GM after a Showroom resync. Does not Force-Refresh (no
stuck-lock nudge). If the snapshot was marked stale, hydrate will scrape.
*/
export async function reloadOptimizerFromCache(): Promise<void> {
  const ccPanel = document.querySelector<HTMLElement>(`#${CC_PANEL_ID}`);
  if (ccPanel) {
    delete ccPanel.dataset.aoReady;
  }
  const showroomPanel = document.querySelector<HTMLElement>(`#${INLINE_ID}`);
  if (showroomPanel) {
    delete showroomPanel.dataset.aoReady;
  }
  const achPanel = document.querySelector<HTMLElement>(`#${ACH_PANEL_ID}`);
  if (achPanel) {
    delete achPanel.dataset.aoReady;
  }
  await injectControlCenterPanel();
  await injectShowroomPanel();
  await injectAchievementsPanel();
  const modal = document.querySelector<OptimizerModal>(`#${MODAL_ID}`);
  await modal?.__aoRefresh?.({ remote: true });
}

const DEFAULT_INLINE_PANEL_IDS = {
  equipId: 'ao-inline-equip',
  openId: 'ao-inline-open',
} as const;

function bindShowroomPanelActions(
  panel: HTMLElement,
  data: Awaited<ReturnType<typeof gatherData>>,
): void {
  const tree = panelTree(panel);
  const areActionsEnabled = areAccountActionsEnabled(data.settings);
  const bindLoadoutButton = (
    id: string,
    combo: OptimizerResult['best'],
    label: string,
  ): void => {
    tree.querySelector(id)?.addEventListener('click', () => {
      if (areActionsEnabled) {
        void confirmAndApplyCombo(
          combo,
          data.result.current,
          data.settings,
          label,
        );
        return;
      }
      void showLoadoutPreview(combo, label);
    });
  };
  bindLoadoutButton('#ao-inline-equip', data.result.best, 'recommended');
  bindLoadoutButton(
    '#ao-inline-equip-allarp',
    data.result.allArpLoadout,
    'All-ARP%',
  );
  bindLoadoutButton(
    '#ao-inline-equip-monthly',
    data.result.monthlyMetaLoadout,
    'monthly META',
  );
  bindLoadoutButton(
    '#ao-inline-equip-market',
    data.result.marketDiscountLoadout,
    'market discount',
  );
  tree.querySelector('#ao-inline-open')?.addEventListener('click', () => {
    void openOptimizerModal();
  });
}

function bindInlinePanelActions(
  panel: HTMLElement,
  data: Awaited<ReturnType<typeof gatherData>>,
  ids: {
    equipId: string;
    openId: string;
  } = DEFAULT_INLINE_PANEL_IDS,
): void {
  const tree = panelTree(panel);
  tree.querySelector(`#${ids.equipId}`)?.addEventListener('click', () => {
    void confirmAndApplyLoadout(data.result, data.settings);
  });
  tree.querySelector(`#${ids.openId}`)?.addEventListener('click', () => {
    void openOptimizerModal();
  });
}

function renderBattlePassClaimBarBody(): string {
  const live = scrapeBattlePassFromDocument(document);
  const cached = gatheredCache.current;
  const battlePass = live ?? cached?.siteState.battlePass;
  const claimButtonCount = listBattlePassClaimButtons().length;
  const count =
    live?.readyToClaim ??
    (claimButtonCount > 0 ? claimButtonCount : (battlePass?.readyToClaim ?? 0));
  if (count <= 0) {
    return `
      <div class="ao-heading">Battle Pass</div>
      <div class="ao-muted">No rewards waiting to claim</div>
    `;
  }
  const shouldWait =
    cached === undefined
      ? (battlePass?.readyToClaimArp ?? 0) > 0
      : cached.result.deferBattlePassClaims === true;
  const shouldShowClaimAll = shouldShowBattlePassClaimAll(
    battlePass,
    shouldWait,
  );
  const shouldSkipArpBoosts = shouldSkipArpInBattlePassClaimAll(
    battlePass,
    shouldWait,
  );
  const skipArp = shouldSkipArpBoosts ? ' data-skip-arp="1"' : '';
  const areActionsEnabled =
    cached !== undefined && areAccountActionsEnabled(cached.settings);
  let claimButton =
    '<div class="ao-muted">Wait to claim ARP Boosts until All-ARP% is equipped</div>';
  if (shouldShowClaimAll && areActionsEnabled) {
    claimButton = `<div class="ao-actions"><button type="button" class="ao-claim-btn"${skipArp}>${battlePassClaimButtonLabel(shouldSkipArpBoosts)}</button></div>`;
  } else if (shouldShowClaimAll) {
    claimButton = '';
  }
  return `
    <div class="ao-heading">Battle Pass</div>
    <div class="ao-row"><strong>${count} ready to claim</strong></div>
    ${claimButton}
  `;
}

async function paintBattlePassClaimBar(): Promise<void> {
  if (!gatheredCache.current) {
    await gatherData({ remote: false });
  }
  const panel = document.querySelector<HTMLElement>(`#${BP_CLAIM_BAR_ID}`);
  if (!panel?.shadowRoot) {
    return;
  }
  replaceInlinePanelBody(panel, renderBattlePassClaimBarBody());
  bindClaimAllButtons(panelTree(panel));
}

function injectBattlePassClaimBar(): void {
  ensureOptimizerStyles();
  let panel = document.querySelector<HTMLElement>(`#${BP_CLAIM_BAR_ID}`);
  if (!panel) {
    panel = document.createElement('div');
    panel.id = BP_CLAIM_BAR_ID;
    mountInlinePanelShadow(panel, renderBattlePassClaimBarBody());
  }
  insertControlCenterHost(panel);
  bindClaimAllButtons(panelTree(panel));
}

function ensureAchievementsHost(): HTMLElement {
  const existing = document.querySelector<HTMLElement>(`#${ACH_PANEL_ID}`);
  if (existing) {
    watchAchievementsHost(existing);
    return existing;
  }
  const panel = document.createElement('div');
  panel.id = ACH_PANEL_ID;
  mountInlinePanelShadow(panel, renderPanelSkeleton('Loading achievements…'));
  watchAchievementsHost(panel);
  return panel;
}

function renderAchievementsPageBody(
  data: GatheredData,
  options: { isHydrating?: boolean } = {},
): string {
  const hydrateBanner = options.isHydrating
    ? renderHydrateBanner('Updating in the background…')
    : '';
  const isEnabled = areAchievementsEnabled(data.settings);
  const helperSwitch = isAchievementsHelperFeatureEnabled
    ? `<div class="ao-notify">${renderAchievementHelperSwitch(isEnabled)}</div>`
    : '';
  // Profile page: only show automation controls when already on (turn on elsewhere).
  const autoControls = areAchievementAutomationsEnabled(
    data.achievementSettings,
  )
    ? renderAchievementAutoControls(data.achievementSettings)
    : '';
  const body = isEnabled
    ? `${autoControls}
    ${renderAchievementsPanel({
      snapshot: data.achievements,
      settings: data.achievementSettings,
      isEnabled: true,
      cooldowns: data.achievementCooldowns,
    })}`
    : '<div class="ao-muted">Turn on Achievements helper above to track progress here.</div>';
  return `
    <div class="ao-heading">Achievements helper</div>
    ${hydrateBanner}
    ${helperSwitch}
    ${body}
    <div class="ao-actions">
      <button type="button" id="ao-ach-open" class="ao-secondary">Open Full Panel</button>
      <button type="button" id="ao-ach-refresh" class="ao-secondary">Refresh</button>
    </div>
  `;
}

/**
Re-paint achievements page from GM cache only — no remote hydrate banner.
Used after settings toggles that do not change scraped progress.
*/
async function repaintAchievementsPanelSettings(): Promise<void> {
  const panel = document.querySelector<HTMLElement>(`#${ACH_PANEL_ID}`);
  if (!panel?.shadowRoot) {
    return;
  }
  const data = await gatherData({ remote: false });
  paintAchievementsPanel(panel, data, false);
}

function paintAchievementsPanel(
  panel: HTMLElement,
  data: GatheredData,
  isHydrating: boolean,
): void {
  replaceInlinePanelBody(
    panel,
    renderAchievementsPageBody(data, { isHydrating }),
  );
  const tree = panelTree(panel);
  tree.querySelector('#ao-ach-open')?.addEventListener('click', () => {
    void openOptimizerModal();
  });
  tree.querySelector('#ao-ach-refresh')?.addEventListener('click', () => {
    void injectAchievementsPanel({ force: true });
  });
  bindAchievementOpenButtons(tree, () =>
    injectAchievementsPanel({ force: true }),
  );
  bindAchievementHelperSwitch(tree, () => repaintAchievementsPanelSettings());
  // Settings only — do not schedule catch-up or force Refresh from toggles.
  bindAchievementAutomationSwitches(tree, () =>
    repaintAchievementsPanelSettings(),
  );
}

export async function injectAchievementsPanel(
  options: { force?: boolean } = {},
): Promise<void> {
  if (!isAchievementsHelperFeatureEnabled || !isAchievementsPage()) {
    return;
  }
  ensureOptimizerStyles();
  await waitForAchievementsMount();
  const panel = ensureAchievementsHost();
  if (panel.dataset.aoReady === '1' && options.force !== true) {
    return;
  }
  const generation = bumpPanelGeneration(panel);
  const paint = (data: GatheredData, isHydrating: boolean): void => {
    paintAchievementsPanel(panel, data, isHydrating);
  };
  await fillPanelFromCacheThenHydrate(panel, generation, paint, options);
  if (isPanelGenerationCurrent(panel, generation)) {
    panel.dataset.aoReady = '1';
  }
}

export function initArtifactOptimizer(): void {
  ensureOptimizerStyles();
  watchOptimizerMenuButton();
  initTwitchQuestTitleInject();
  void import('../debugTrace').then(({ installDebugActionTraceConsole }) => {
    installDebugActionTraceConsole();
  });

  if (isControlCenterPage()) {
    ensureControlCenterHost();
    void injectControlCenterPanel();
    watchControlCenterPage(async (state) => {
      await applyAsceCommunityHours(state);
      await saveSiteState(state);
      const data = await gatherData({ remote: false });
      const panel = document.querySelector<HTMLElement>(`#${CC_PANEL_ID}`);
      if (panel?.shadowRoot) {
        paintControlCenterPanel(panel, data, false);
      }
      const achPanel = ensureControlCenterAchievementsHost(
        areAchievementsEnabled(data.settings),
      );
      if (achPanel?.shadowRoot) {
        paintControlCenterAchievementsPanel(achPanel, data, false);
      }
      armAutoEquipFromPaintedGather(data);
    });
  } else if (isArtifactsShowroomPage()) {
    ensureShowroomHost();
    void injectShowroomPanel();
  } else if (isAchievementsPage()) {
    if (isAchievementsHelperFeatureEnabled) {
      ensureAchievementsHost();
      void injectAchievementsPanel();
    }
  } else if (isSiteStatePage()) {
    if (location.pathname.includes('/battle-pass')) {
      injectBattlePassClaimBar();
      watchBattlePassPage(async (state) => {
        await applyAsceCommunityHours(state);
        await saveSiteState(state);
        await paintBattlePassClaimBar();
      });
      void (async () => {
        await waitForBattlePassDocument();
        await paintBattlePassClaimBar();
        await consumePendingBattlePassClaimAll();
        await paintBattlePassClaimBar();
      })();
    } else if (location.pathname.includes('/arp-log')) {
      watchArpLogPage(async (state) => {
        await applyAsceCommunityHours(state);
        await saveSiteState(state);
      });
    } else if (location.pathname.includes('/steam/community-event')) {
      watchCommunityEventPage(async (state) => {
        await applyAsceCommunityHours(state);
        await saveSiteState(state);
      });
    } else if (
      location.pathname.includes('/game-vault') ||
      location.pathname.includes('/marketplace/game-vault')
    ) {
      watchGameVaultPage(async (state) => {
        await applyAsceCommunityHours(state);
        await saveSiteState(state);
      });
    } else if (
      location.pathname.includes('/marketplace') &&
      !location.pathname.includes('/game-vault')
    ) {
      watchMarketplaceFragmentsPage(async (state) => {
        await applyAsceCommunityHours(state);
        await saveSiteState(state);
      });
    } else if (/\/steam\/quests\/.+/.test(location.pathname)) {
      watchSteamQuestDetailPage(async (state) => {
        await applyAsceCommunityHours(state);
        await saveSiteState(state);
      });
    } else {
      void (async () => {
        const state = await refreshSiteStateFromPage();
        await applyAsceCommunityHours(state);
        await saveSiteState(state);
      })();
    }
  }

  createOptimizerModal();
  void warmNotificationSchedule();
}

import {
  bindAchievementAutomationSwitches,
  bindAchievementOpenButtons,
} from '../../achievements/ui';
import { applyLoadout, upgradeArtifact } from '../api';
import { artifactTierAt } from '../data';
import {
  didSetBrowserNotifications,
  isNotificationPermissionGranted,
  saveNotificationType,
} from '../notifications';
import {
  hasMarketDiscount,
  hasMarketDiscountArtifacts,
  lockWindowArpLossLines,
  pickHighestWeeklyArpCombo,
  type OptimizerResult,
  type ScoredCombo,
} from '../optimizer';
import {
  confirmShowroomLoadout,
  resyncShowroomSnapshot,
} from '../remoteScrape';
import {
  applySnapshotUpgrade,
  isArtifactsShowroomPage,
  type OwnedArtifact,
} from '../scraper';
import {
  areAccountActionsEnabled,
  clampUtcDailyEndBufferHours,
  compileTwitchTitlePreferRegex,
  getArtifactSettings,
  normalizeTwitchPickRuleOrder,
  normalizeTwitchTitlePreferPattern,
  NOTIFICATION_TYPE_KEYS,
  parsePreferredTwitchStreamers,
  saveArtifactSettings,
  type ArtifactOptimizerSettings,
} from '../settings';
import { bindTwitchAuthControls } from '../twitch/connectUi';
import { collectPageTwitchLogins } from '../twitch/titlesInject';
import { bindClaimAllButtons } from './battlePassClaim';
import {
  didAllowAccountActions,
  didConfirmAoDialog,
  showAoAlert,
  showAoToast,
} from './dialog';
import { gatheredCache, isControlCenterPage } from './gather';
import {
  artifactsAfterImmediateEquip,
  artifactsForDisplay,
  formatLockedSlotParts,
  isSameLoadout,
  loadoutLabel,
  loadoutSetNames,
  planLoadoutChanges,
  type ArtifactSlot,
  type LoadoutChangePlan,
} from './loadoutPlan';
import {
  injectControlCenterPanel,
  injectShowroomPanel,
  reloadOptimizerFromCache,
} from './panels';
import {
  bindVaultDiscountActions,
  formatArpLossBreakdownLines,
} from './render';
import { bindOpenTwitchButtons } from './twitchPick';

function readActivitiesFromForm(
  root: ParentNode,
  current: ArtifactOptimizerSettings['activities'],
): ArtifactOptimizerSettings['activities'] {
  const activities = { ...current };
  for (const key of Object.keys(activities) as (keyof typeof activities)[]) {
    const enabled = root.querySelector<HTMLInputElement>(
      `input[data-activity="${CSS.escape(key)}"]`,
    )?.checked;
    const frequencyRaw =
      root.querySelector<HTMLInputElement>(
        `input[data-freq="${CSS.escape(key)}"]`,
      )?.value ?? '';
    const frequency = Number(frequencyRaw);
    activities[key] = {
      enabled: enabled ?? activities[key].enabled,
      frequency:
        frequencyRaw.trim() === '' || Number.isNaN(frequency)
          ? activities[key].frequency
          : frequency,
    };
  }
  return activities;
}

type TitlePreferPatternRead =
  | { kind: 'missing' }
  | { kind: 'invalid'; pattern: string }
  | { kind: 'ok'; pattern: string };

function readTitlePreferPattern(root: ParentNode): TitlePreferPatternRead {
  const input = root.querySelector<HTMLInputElement>(
    '#ao-twitch-title-pattern',
  );
  if (!input) {
    return { kind: 'missing' };
  }
  const pattern = normalizeTwitchTitlePreferPattern(input.value);
  if (pattern && !compileTwitchTitlePreferRegex(pattern)) {
    return { kind: 'invalid', pattern };
  }
  return { kind: 'ok', pattern };
}

/**
Read Twitch Open-stream fields from a form root. Returns false when save
should abort (invalid title RegExp).
*/
export async function didPersistTwitchFormSettings(
  root: ParentNode,
): Promise<boolean> {
  const patch: Partial<ArtifactOptimizerSettings> = {};
  const twitchInput = root.querySelector<HTMLTextAreaElement>(
    '#ao-preferred-twitch',
  );
  if (twitchInput) {
    patch.preferredTwitchStreamers = parsePreferredTwitchStreamers(
      twitchInput.value,
    );
  }
  const blockedTwitchInput =
    root.querySelector<HTMLTextAreaElement>('#ao-blocked-twitch');
  if (blockedTwitchInput) {
    patch.blockedTwitchStreamers = parsePreferredTwitchStreamers(
      blockedTwitchInput.value,
    );
  }
  const titlePattern = readTitlePreferPattern(root);
  if (titlePattern.kind === 'invalid') {
    await showAoAlert(
      `Invalid title pattern RegExp: ${titlePattern.pattern}`,
      'Prefer title pattern',
    );
    return false;
  }
  if (titlePattern.kind === 'ok') {
    patch.twitchTitlePreferPattern = titlePattern.pattern;
  }
  const pickRules = root.querySelector('#ao-twitch-pick-rules');
  if (pickRules) {
    patch.twitchPickRuleOrder = normalizeTwitchPickRuleOrder(
      [...pickRules.querySelectorAll<HTMLElement>('[data-rule]')].map(
        (item) => item.dataset.rule,
      ),
    );
  }
  if (Object.keys(patch).length === 0) {
    return true;
  }
  await saveArtifactSettings(patch);
  return true;
}

export async function persistFormSettings(root: ParentNode): Promise<void> {
  const settings = await getArtifactSettings();
  const patch: Partial<ArtifactOptimizerSettings> = {
    activities: readActivitiesFromForm(root, settings.activities),
  };
  const vaultInput = root.querySelector<HTMLInputElement>('#ao-vault-price');
  if (vaultInput) {
    const vault = Number(vaultInput.value);
    patch.pendingVaultPurchaseArp = Number.isNaN(vault) ? 0 : vault;
  }
  const fragsRaw =
    root.querySelector<HTMLInputElement>('#ao-manual-frags')?.value ?? '';
  const parsedFrags = Number(fragsRaw);
  if (fragsRaw.trim() !== '' && !Number.isNaN(parsedFrags)) {
    patch.manualFragments = parsedFrags;
  }
  if (!(await didPersistTwitchFormSettings(root))) {
    return;
  }
  const cutoffInput = root.querySelector<HTMLInputElement>(
    '#ao-utc-daily-cutoff',
  );
  if (cutoffInput) {
    const cutoff = Number(cutoffInput.value);
    patch.utcDailyEndBufferHours = Number.isNaN(cutoff)
      ? settings.utcDailyEndBufferHours
      : clampUtcDailyEndBufferHours(cutoff);
  }
  await saveArtifactSettings(patch);
}

export async function confirmAndApplyLoadout(
  result: OptimizerResult,
  settings: ArtifactOptimizerSettings,
): Promise<void> {
  await confirmAndApplyCombo(
    result.best,
    result.current,
    settings,
    'recommended',
    {
      result,
    },
  );
}

/**
Clear one-shot marketplace discount prioritization only after a qualifying
≥10% discount loadout is actually worn (partial swaps that do not yet hit
the bar keep the switch on so remaining pieces stay prioritized).
*/
export async function didClearMarketplaceDiscountPriorityAfterEquip(
  worn: ScoredCombo | OwnedArtifact[] | undefined,
): Promise<boolean> {
  const settings = await getArtifactSettings();
  if (!settings.marketplaceDiscountPriorityPending) {
    return false;
  }
  const artifacts = Array.isArray(worn) ? worn : worn?.artifacts;
  if (!hasMarketDiscountArtifacts(artifacts)) {
    return false;
  }
  await saveArtifactSettings({ marketplaceDiscountPriorityPending: false });
  showAoToast(
    'Market-discount equipped — you have ~24h to shop. Back to ARP optimization.',
  );
  return true;
}

/**
Worn pieces after the API applied some (or all) of a loadout plan.
*/
function wornAfterAppliedEquip(
  current: ScoredCombo | undefined,
  target: ScoredCombo,
  plan: LoadoutChangePlan,
  applied: { artifactId: number; position: ArtifactSlot }[],
): OwnedArtifact[] {
  if (applied.length === 0) {
    return current?.artifacts ?? [];
  }
  const appliedPlan: LoadoutChangePlan = {
    ...plan,
    now: plan.now.filter((change) =>
      applied.some(
        (row) =>
          row.artifactId === change.artifactId &&
          row.position === change.position,
      ),
    ),
  };
  return artifactsAfterImmediateEquip(current, target, appliedPlan);
}

export async function confirmAndApplyCombo(
  combo: ScoredCombo | undefined,
  current: ScoredCombo | undefined,
  settings: ArtifactOptimizerSettings,
  label: string,
  options?: { result?: OptimizerResult; skipConfirm?: boolean },
): Promise<void> {
  await didConfirmAndApplyCombo(combo, current, settings, label, options);
}

/**
Same as `confirmAndApplyCombo`, returning whether any slot was applied.
*/
export async function didConfirmAndApplyCombo(
  combo: ScoredCombo | undefined,
  current: ScoredCombo | undefined,
  settings: ArtifactOptimizerSettings,
  label: string,
  options?: { result?: OptimizerResult; skipConfirm?: boolean },
): Promise<boolean> {
  const result = options?.result;
  const isSkipConfirm = options?.skipConfirm === true;
  if (isSkipConfirm) {
    if (!areAccountActionsEnabled(settings)) {
      return false;
    }
  } else if (!(await didAllowAccountActions())) {
    return false;
  }
  if (!combo || combo.artifacts.length === 0) {
    if (!isSkipConfirm) {
      await showAoAlert(`No ${label} loadout available.`);
    }
    return false;
  }

  const resolved = await resolveLoadoutPlan(combo, current, settings, label, {
    ...(result !== undefined && { result }),
    skipConfirm: isSkipConfirm,
  });
  if (!resolved) {
    return false;
  }

  const currentlyEquipped = (current?.artifacts ?? [])
    .filter(
      (artifact): artifact is typeof artifact & { equippedPosition: number } =>
        artifact.equippedPosition !== undefined,
    )
    .map((artifact) => ({
      artifactId: artifact.instanceId,
      position: artifact.equippedPosition,
    }));

  const { allOk, results, applied } = await applyLoadout(
    resolved.now,
    currentlyEquipped,
  );
  const worn = wornAfterAppliedEquip(current, combo, resolved, applied);
  if (allOk || applied.length > 0) {
    if (applied.length > 0) {
      await confirmShowroomLoadout(applied);
    }
    await didClearMarketplaceDiscountPriorityAfterEquip(worn);
    notifyLoadoutResult(allOk, results, label);
    return applied.length > 0;
  }
  return didRecoverFailedEquip(resolved, label, results);
}

async function didRecoverFailedEquip(
  resolved: LoadoutChangePlan,
  label: string,
  results: { ok: boolean; error?: string; message?: string }[],
): Promise<boolean> {
  const { snapshot, didChange } = await resyncShowroomSnapshot();
  await reloadOptimizerFromCache();
  const isAlreadyOn =
    snapshot !== undefined &&
    resolved.now.every((target) =>
      snapshot.artifacts.some(
        (artifact) =>
          artifact.instanceId === target.artifactId &&
          artifact.equippedPosition === target.position,
      ),
    );
  if (isAlreadyOn) {
    showAoToast(
      'Those artifacts were already equipped. Recommendations updated.',
    );
    return false;
  }
  if (didChange) {
    showAoToast('Showroom was out of date. Recommendations updated.');
    return false;
  }
  notifyLoadoutResult(false, results, label);
  return false;
}

function namedLoadout(
  label: string,
  activeSetNames: string[] | undefined,
): string {
  return !activeSetNames || activeSetNames.length === 0
    ? label
    : `${label} (${activeSetNames.join(', ')})`;
}

async function explainNothingToEquip(
  label: string,
  plan: LoadoutChangePlan,
  settings: ArtifactOptimizerSettings,
  options?: {
    allArpLabel?: string;
    slotLocks?: Partial<Record<ArtifactSlot, boolean>>;
    activeSetNames?: string[];
  },
): Promise<void> {
  const named = namedLoadout(label, options?.activeSetNames);
  const lines: string[] = [];
  if (plan.later.length > 0) {
    lines.push(`No unlocked slots for ${named} yet.`);
    if (plan.laterNames.length > 0) {
      lines.push(`Still needed: ${plan.laterNames.join(', ')}.`);
    }
  } else if (options?.allArpLabel) {
    lines.push(
      `The ${named} loadout is already equipped.`,
      `All-ARP% still needed:\n${options.allArpLabel}`,
    );
  } else {
    lines.push(`The ${named} loadout is already equipped.`);
  }
  if (plan.lockedSlots.length > 0) {
    const parts = formatLockedSlotParts(
      settings,
      plan.lockedSlots,
      options?.slotLocks,
    );
    lines.push(`Slots on cooldown: ${parts.join(', ')}.`);
  }
  lines.push('Use Refresh if lock icons look out of date.');
  await showAoAlert(lines.join('\n\n'));
}

function allArpTargetArtifacts(
  result: OptimizerResult | undefined,
): ScoredCombo['artifacts'] | undefined {
  const deferred = result?.deferredAllArp?.artifacts;
  if (deferred && deferred.length > 0) {
    return deferred;
  }
  const loadout = result?.allArpLoadout?.artifacts;
  return loadout && loadout.length > 0 ? loadout : undefined;
}

/**
Recommended is already on — offer All-ARP% into free slots when available.
*/
async function resolveAllArpWhenRecommendedEquipped(
  current: ScoredCombo | undefined,
  settings: ArtifactOptimizerSettings,
  result: OptimizerResult | undefined,
  recommendedPlan: LoadoutChangePlan,
  options?: { skipConfirm?: boolean },
): Promise<LoadoutChangePlan | undefined> {
  const isSkipConfirm = options?.skipConfirm === true;
  const allArp = allArpTargetArtifacts(result);
  if (!allArp || isSameLoadout(current?.artifacts, allArp)) {
    if (!isSkipConfirm) {
      await explainNothingToEquip('recommended', recommendedPlan, settings, {
        activeSetNames: loadoutSetNames(current?.artifacts),
        ...(result?.slotLocks && { slotLocks: result.slotLocks }),
      });
    }
    return undefined;
  }

  const allArpLabel = loadoutLabel(allArp);
  const allArpSetNames = loadoutSetNames(allArp);
  const unlockedPlan = planLoadoutChanges(
    allArp,
    current,
    settings,
    result?.slotLocks,
  );
  if (unlockedPlan.now.length > 0) {
    if (isSkipConfirm) {
      return unlockedPlan;
    }
    const isOk = await didConfirmNormalEquip(
      unlockedPlan,
      'All-ARP%',
      settings,
      {
        activeSetNames: allArpSetNames,
        ...(result?.slotLocks && { slotLocks: result.slotLocks }),
      },
    );
    return isOk ? unlockedPlan : undefined;
  }

  if (!isSkipConfirm) {
    await explainNothingToEquip('recommended', unlockedPlan, settings, {
      allArpLabel: namedLoadout(allArpLabel, allArpSetNames),
      activeSetNames: loadoutSetNames(current?.artifacts),
      ...(result?.slotLocks && { slotLocks: result.slotLocks }),
    });
  }
  return undefined;
}

async function resolveLoadoutPlan(
  combo: ScoredCombo,
  current: ScoredCombo | undefined,
  settings: ArtifactOptimizerSettings,
  label: string,
  options?: { result?: OptimizerResult; skipConfirm?: boolean },
): Promise<LoadoutChangePlan | undefined> {
  const result = options?.result;
  const isSkipConfirm = options?.skipConfirm === true;
  const plan = planLoadoutChanges(
    combo.artifacts,
    current,
    settings,
    result?.slotLocks,
  );
  const activeSetNames = loadoutSetNames(combo.artifacts);
  if (plan.now.length > 0) {
    if (isSkipConfirm) {
      return plan;
    }
    const isOk = await didConfirmNormalEquip(plan, label, settings, {
      activeSetNames,
      ...(result?.slotLocks && { slotLocks: result.slotLocks }),
    });
    return isOk ? plan : undefined;
  }

  if (plan.later.length > 0) {
    if (!isSkipConfirm) {
      await explainNothingToEquip(label, plan, settings, {
        activeSetNames,
        ...(result?.slotLocks && { slotLocks: result.slotLocks }),
      });
    }
    return undefined;
  }

  // Recommended complete — offer All-ARP% when that loadout still differs.
  // Auto-equip only follows explicit action-plan equip steps, not this offer.
  if (label === 'recommended' && !isSkipConfirm) {
    return resolveAllArpWhenRecommendedEquipped(
      current,
      settings,
      result,
      plan,
      { skipConfirm: isSkipConfirm },
    );
  }

  if (!isSkipConfirm) {
    await explainNothingToEquip(label, plan, settings, {
      activeSetNames,
      ...(result?.slotLocks && { slotLocks: result.slotLocks }),
    });
  }
  return undefined;
}

async function didConfirmNormalEquip(
  plan: LoadoutChangePlan,
  label: string,
  settings: ArtifactOptimizerSettings,
  options?: {
    slotLocks?: Partial<Record<ArtifactSlot, boolean>>;
    activeSetNames?: string[];
  },
): Promise<boolean> {
  const nowLines = plan.now
    .map((change) => {
      const incoming = `${change.displayName} → slot ${change.position}`;
      return change.replacedDisplayName
        ? `${incoming} (removing ${change.replacedDisplayName})`
        : incoming;
    })
    .join('\n');
  const lockedNote =
    plan.lockedSlots.length > 0
      ? `\n\nLeaving locked as-is: ${formatLockedSlotParts(
          settings,
          plan.lockedSlots,
          options?.slotLocks,
        ).join(', ')}.`
      : '';
  const laterNote =
    plan.laterNames.length > 0
      ? `\nStill needed later: ${plan.laterNames.join(', ')}.`
      : '';
  return didConfirmAoDialog(
    `Equip ${namedLoadout(label, options?.activeSetNames)} into unlocked slot(s) now?\n\n${nowLines}${lockedNote}${laterNote}\n\nThis uses the live AWA API and starts a 24h cooldown per changed slot.`,
    { title: 'Equip loadout', confirmLabel: 'Equip' },
  );
}

function notifyLoadoutResult(
  isOk: boolean,
  results: { ok: boolean; error?: string; message?: string }[],
  label = 'recommended',
): void {
  const succeeded = results.filter((result) => result.ok).length;
  if (isOk) {
    if (results.length === 0) {
      void showAoAlert(`The ${label} loadout is already equipped.`);
      return;
    }
    showAoToast('Loadout applied. Reloading…');
    location.reload();
    return;
  }
  if (succeeded > 0) {
    showAoToast('Partial loadout applied. Reloading…');
    location.reload();
    return;
  }
  const failed = results.find((r) => !r.ok);
  const error =
    failed?.error ??
    failed?.message ??
    'Unknown error (slot may be locked for 24h)';
  void showAoAlert(`Failed to apply loadout: ${error}`);
}

export async function handleAddManual(root: HTMLElement): Promise<void> {
  const familyId =
    root.querySelector<HTMLSelectElement>('#ao-manual-family')?.value;
  if (!familyId) {
    return;
  }
  const tier = artifactTierAt(
    Number(root.querySelector<HTMLSelectElement>('#ao-manual-tier')?.value),
  );
  if (tier === undefined) {
    return;
  }
  const settings = await getArtifactSettings();
  await saveArtifactSettings({
    manualArtifacts: [...settings.manualArtifacts, { familyId, tier }],
    preferScraped: false,
  });
}

export async function handleRemoveManual(index: number): Promise<void> {
  const settings = await getArtifactSettings();
  const manualArtifacts = settings.manualArtifacts.filter(
    (_, itemIndex) => itemIndex !== index,
  );
  await saveArtifactSettings({ manualArtifacts });
}

export async function showLoadoutPreview(
  combo: ScoredCombo | undefined,
  label: string,
): Promise<void> {
  if (!combo || combo.artifacts.length === 0) {
    await showAoAlert(`No ${label} loadout available.`);
    return;
  }
  const names = artifactsForDisplay(combo)
    .map((artifact) => artifact.displayName)
    .join('\n');
  await showAoAlert(`Equip these on the Showroom:\n\n${names}`, label);
}

export async function handleUpgradeClick(
  instanceId: number,
  onChanged: () => Promise<void>,
): Promise<void> {
  if (!(await didAllowAccountActions())) {
    return;
  }
  const isOk = await didConfirmAoDialog(
    'Upgrade this artifact? This spends fragments and cannot be undone.',
    { title: 'Upgrade artifact', confirmLabel: 'Upgrade', isDanger: true },
  );
  if (!isOk) {
    return;
  }
  const upgradeResult = await upgradeArtifact(instanceId);
  if (!upgradeResult.ok) {
    await showAoAlert(
      `Upgrade failed: ${upgradeResult.error ?? upgradeResult.status}`,
    );
    return;
  }
  await applySnapshotUpgrade(instanceId);
  showAoToast('Artifact upgraded.');
  await onChanged();
  if (isControlCenterPage()) {
    void injectControlCenterPanel({ force: true });
  } else if (isArtifactsShowroomPage()) {
    void injectShowroomPanel({ force: true });
  }
}

function syncNotifyTypesEnabled(root: HTMLElement, isMasterOn: boolean): void {
  const types = root.querySelector('.ao-notify-types');
  if (!(types instanceof HTMLElement)) {
    return;
  }
  if (isMasterOn) {
    delete types.dataset.off;
    return;
  }
  types.dataset.off = '';
}

function syncAccountActionSubsEnabled(
  root: HTMLElement,
  isMasterOn: boolean,
): void {
  const subs = root.querySelector('.ao-account-action-subs');
  if (!(subs instanceof HTMLElement)) {
    return;
  }
  if (isMasterOn) {
    delete subs.dataset.off;
    return;
  }
  subs.dataset.off = '';
}

function syncAchievementsSubEnabled(root: HTMLElement, isOn: boolean): void {
  const sub = root.querySelector<HTMLElement>(':scope .ao-body');
  if (!sub) {
    return;
  }
  sub.classList.toggle('ao-body--off', !isOn);
}

function bindNotificationTypeSwitches(root: HTMLElement): void {
  for (const key of NOTIFICATION_TYPE_KEYS) {
    root
      .querySelector<HTMLInputElement>(`#ao-notify-type-${CSS.escape(key)}`)
      ?.addEventListener('change', (event) => {
        const input = event.currentTarget;
        if (!(input instanceof HTMLInputElement)) {
          return;
        }
        void saveNotificationType(key, input.checked);
      });
  }
}

function notificationBlockedHelp(): string {
  const isMac = /Mac|iPhone|iPad/i.test(navigator.userAgent);
  const systemStep = isMac
    ? 'Open System Settings → Notifications. Find your browser (Zen, Firefox, Chrome, or Edge) and allow notifications.'
    : 'Open your system notification settings and allow this browser.';
  return [
    'The browser blocked notifications, or the test ping did not appear.',
    '',
    '1. If a permission popup appeared, click Allow.',
    `2. ${systemStep}`,
    '3. Flip Desktop notifications on again.',
  ].join('\n');
}

function syncTwitchPickRuleMoveButtons(list: Element): void {
  const items = [...list.querySelectorAll('.ao-pick-rule')];
  for (const [index, item] of items.entries()) {
    const up = item.querySelector<HTMLButtonElement>(
      '[data-ao-pick-move="up"]',
    );
    const down = item.querySelector<HTMLButtonElement>(
      '[data-ao-pick-move="down"]',
    );
    if (up) {
      up.disabled = index === 0;
    }
    if (down) {
      down.disabled = index === items.length - 1;
    }
  }
}

export function bindTwitchPickRuleControls(root: ParentNode): void {
  const list = root.querySelector('#ao-twitch-pick-rules');
  if (!list) {
    return;
  }
  list.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const button = target.closest<HTMLButtonElement>('[data-ao-pick-move]');
    if (!button || button.disabled || !list.contains(button)) {
      return;
    }
    const item = button.closest('.ao-pick-rule');
    if (!item || !list.contains(item)) {
      return;
    }
    const direction = button.dataset.aoPickMove;
    if (direction === 'up') {
      item.previousElementSibling?.before(item);
    } else if (direction === 'down') {
      item.nextElementSibling?.after(item);
    }
    syncTwitchPickRuleMoveButtons(list);
  });
}

export function bindDynamicBody(
  root: HTMLElement,
  onChanged: () => Promise<void>,
): void {
  const pendingClear = gatheredCache.current;
  if (pendingClear?.result.marketplaceDiscountPriority?.alreadyEquipped) {
    void didClearMarketplaceDiscountPriorityAfterEquip(
      pendingClear.result.current,
    ).then(() => reloadOptimizerFromCache());
  }
  bindTwitchAuthControls(root, {
    titleLogins: collectPageTwitchLogins,
  });
  bindTwitchPickRuleControls(root);
  root
    .querySelector<HTMLInputElement>('#ao-account-actions')
    ?.addEventListener('change', (event) => {
      const input = event.currentTarget;
      if (!(input instanceof HTMLInputElement)) {
        return;
      }
      void (async () => {
        if (!input.checked) {
          await saveArtifactSettings({ allowAccountActions: false });
          syncAccountActionSubsEnabled(root, false);
          await reloadOptimizerFromCache();
          return;
        }
        const didAgree = await didConfirmAoDialog(
          [
            'This lets AWA Toolkit change your equipped artifacts, spend fragments on upgrades, and claim Battle Pass rewards using the site APIs.',
            '',
            'Use at your own risk.',
          ].join('\n'),
          {
            title: 'Enable account actions?',
            confirmLabel: 'Enable',
            isDanger: true,
          },
        );
        if (!didAgree) {
          input.checked = false;
          return;
        }
        await saveArtifactSettings({ allowAccountActions: true });
        syncAccountActionSubsEnabled(root, true);
        await reloadOptimizerFromCache();
      })();
    });
  root
    .querySelector<HTMLInputElement>('#ao-auto-equip')
    ?.addEventListener('change', (event) => {
      const input = event.currentTarget;
      if (!(input instanceof HTMLInputElement)) {
        return;
      }
      void (async () => {
        if (!input.checked) {
          await saveArtifactSettings({ autoEquipArtifacts: false });
          await reloadOptimizerFromCache();
          return;
        }
        const didAgree = await didConfirmAoDialog(
          [
            'Auto-equip will change your loadout as soon as the action plan says a swap is ready.',
            '',
            'That starts a 24h lock on every changed slot. Only turn this on if you want the toolkit to act on its own.',
          ].join('\n'),
          {
            title: 'Enable auto-equip?',
            confirmLabel: 'Enable auto-equip',
            isDanger: true,
          },
        );
        if (!didAgree) {
          input.checked = false;
          return;
        }
        await saveArtifactSettings({ autoEquipArtifacts: true });
        await reloadOptimizerFromCache();
      })();
    });
  root
    .querySelector<HTMLInputElement>('#ao-marketplace-discount-priority')
    ?.addEventListener('change', (event) => {
      const input = event.currentTarget;
      if (!(input instanceof HTMLInputElement)) {
        return;
      }
      void (async () => {
        if (!input.checked) {
          await saveArtifactSettings({
            marketplaceDiscountPriorityPending: false,
          });
          await reloadOptimizerFromCache();
          return;
        }
        const gathered = gatheredCache.current;
        const discount =
          gathered?.result.marketDiscountLoadout ??
          (hasMarketDiscount(gathered?.result.best)
            ? gathered?.result.best
            : undefined);
        if (!discount || !hasMarketDiscount(discount)) {
          input.checked = false;
          await showAoAlert(
            'Marketplace discount prioritization needs a ≥10% discount set (e.g. Stanley Excavation or Light Warping Platinum).',
            'No market-discount set',
          );
          return;
        }
        const arpBest = pickHighestWeeklyArpCombo(
          gathered?.result.current,
          gathered?.result.best,
          ...(gathered?.result.alternatives ?? []),
        );
        const delta = Math.max(
          0,
          (arpBest?.weeklyArp ?? 0) - discount.weeklyArp,
        );
        const lossLines =
          arpBest && delta > 0 ? lockWindowArpLossLines(arpBest, discount) : [];
        const lossBreakdown = formatArpLossBreakdownLines(lossLines);
        const didAgree = await didConfirmAoDialog(
          [
            'Equip your market-discount set so you can shop with the ARP marketplace discount.',
            '',
            delta > 0
              ? `Estimated lock-window cost: ~${String(delta)} ARP.`
              : 'Lock-window ARP looks similar to your best set.',
          ].join('\n'),
          {
            title: 'Prioritize marketplace discount?',
            confirmLabel: 'Prioritize',
            ...(lossBreakdown.length > 0 && {
              detailBox: {
                title: 'Breakdown (ARP-optimal → discount)',
                lines: lossBreakdown,
              },
            }),
            afterMessage: [
              'Delay Steam Quests until after the swap when possible. Finish non-delayable dailies first if the action plan warns.',
              '',
              'After discount gear is equipped, this switch turns off and you have ~24h to buy.',
            ].join('\n'),
          },
        );
        if (!didAgree) {
          input.checked = false;
          return;
        }
        if (hasMarketDiscount(gathered?.result.current)) {
          await saveArtifactSettings({
            marketplaceDiscountPriorityPending: false,
          });
          showAoToast(
            'Market-discount already equipped — you have ~24h to shop.',
          );
          input.checked = false;
          await reloadOptimizerFromCache();
          return;
        }
        await saveArtifactSettings({
          marketplaceDiscountPriorityPending: true,
        });
        await reloadOptimizerFromCache();
      })();
    });
  root
    .querySelector<HTMLInputElement>('#ao-achievements-enabled')
    ?.addEventListener('change', (event) => {
      const input = event.currentTarget;
      if (!(input instanceof HTMLInputElement)) {
        return;
      }
      void (async () => {
        await saveArtifactSettings({ achievementsEnabled: input.checked });
        syncAchievementsSubEnabled(root, input.checked);
        await reloadOptimizerFromCache();
      })();
    });
  root
    .querySelector<HTMLInputElement>('#ao-browser-notifications')
    ?.addEventListener('change', (event) => {
      const input = event.currentTarget;
      if (!(input instanceof HTMLInputElement)) {
        return;
      }
      void (async () => {
        if (!input.checked) {
          await didSetBrowserNotifications(false);
          syncNotifyTypesEnabled(root, false);
          return;
        }
        if (!isNotificationPermissionGranted()) {
          const didAgree = await didConfirmAoDialog(
            [
              'AWA Toolkit can ping you when:',
              '',
              '• A recommended swap is ready after a 24h lock',
              '• Community hours unlock',
              '• Game Vault opens or new games appear',
              '• A new official key giveaway is posted',
              '',
              'Your browser will ask for permission next. Click Allow.',
              '',
              'You should then see a test notification. If you do not, we will show how to turn them on in system settings.',
            ].join('\n'),
            {
              title: 'Enable desktop notifications?',
              confirmLabel: 'Enable',
            },
          );
          if (!didAgree) {
            input.checked = false;
            return;
          }
        }
        const didEnable = await didSetBrowserNotifications(
          true,
          gatheredCache.current,
        );
        if (didEnable) {
          syncNotifyTypesEnabled(root, true);
          return;
        }
        input.checked = false;
        await didSetBrowserNotifications(false);
        syncNotifyTypesEnabled(root, false);
        await showAoAlert(notificationBlockedHelp(), 'Notifications blocked');
      })();
    });
  bindNotificationTypeSwitches(root);

  root.querySelector('#ao-add-manual')?.addEventListener('click', () => {
    void handleAddManual(root).then(onChanged);
  });

  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '.ao-remove-manual',
  )) {
    button.addEventListener('click', () => {
      void handleRemoveManual(Number(button.dataset.index)).then(onChanged);
    });
  }

  bindUpgradeButtons(root, onChanged);
  bindClaimAllButtons(root);
  bindOpenTwitchButtons(root);
  bindVaultDiscountActions(root, onChanged);
  bindAchievementOpenButtons(root, onChanged);
  // Persist only — do not refreshView / start heavy automations from settings.
  bindAchievementAutomationSwitches(root);
  const gathered = gatheredCache.current;
  if (gathered) {
    bindEquipTodoButtons(root, gathered.result, gathered.settings);
  }
}

export function bindEquipTodoButtons(
  root: ParentNode,
  result: OptimizerResult,
  settings: ArtifactOptimizerSettings,
): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '.ao-equip-btn',
  )) {
    button.addEventListener('click', () => {
      const isAllArp = button.dataset.equip === 'allArp';
      void confirmAndApplyCombo(
        isAllArp ? result.allArpLoadout : result.best,
        result.current,
        settings,
        isAllArp ? 'All-ARP%' : 'recommended',
        { result },
      );
    });
  }
}

export function bindUpgradeButtons(
  root: ParentNode,
  onChanged: () => Promise<void>,
): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '.ao-upgrade-btn',
  )) {
    button.addEventListener('click', () => {
      void handleUpgradeClick(Number(button.dataset.id), onChanged);
    });
  }
}

import type { AchievementSnapshot } from '../../achievements/scraper';
import {
  defaultAchievementSettings,
  type AchievementSettings,
  type AutomationCooldowns,
} from '../../achievements/settings';
import {
  renderAchievementAutoControls,
  renderAchievementHelperSwitch,
  renderAchievementsPanel,
} from '../../achievements/ui';
import { ARTIFACTS, CREDIT_SOURCES, TIER_LABELS } from '../data';
import type {
  BreakdownLine,
  OptimizerResult,
  UpgradeSuggestion,
} from '../optimizer';
import type { ArtifactSnapshot } from '../scraper';
import {
  areAccountActionsEnabled,
  areAchievementsEnabled,
  isAchievementsHelperFeatureEnabled,
  isNotificationTypeEnabled,
  MAX_UTC_DAILY_END_BUFFER_HOURS,
  NOTIFICATION_TYPE_COPY,
  NOTIFICATION_TYPE_KEYS,
  saveArtifactSettings,
  TWITCH_PICK_RULE_LABELS,
  type ArtifactOptimizerSettings,
  type TwitchPickRule,
} from '../settings';
import {
  battlePassRemainingMs,
  describeCommunityEventPendingParts,
  type ActivityKey,
  type SiteState,
} from '../siteState';
import {
  battlePassClaimButtonLabel,
  shouldShowBattlePassClaimAll,
  shouldSkipArpInBattlePassClaimAll,
} from '../siteState/battlePass';
import { renderTwitchAuthControlsHtml } from '../twitch/connectUi';
import { wrapArtifactNames } from './artifactTip';
import {
  artifactsForDisplay,
  comboLabel,
  escapeHtml,
  formatLockedSlotParts,
  formatMs,
} from './loadoutPlan';

export function renderSectionDivider(): string {
  return '<hr class="ao-divider" />';
}

function renderNotifySwitch(options: {
  id: string;
  title: string;
  hint: string;
  isChecked: boolean;
  isSmall?: boolean;
}): string {
  const sizeClass = options.isSmall === true ? ' ao-switch-sm' : '';
  return `
      <label class="ao-switch${sizeClass}">
        <span class="ao-switch-copy">
          <span class="ao-switch-title">${escapeHtml(options.title)}</span>
          <span class="ao-switch-hint">${escapeHtml(options.hint)}</span>
        </span>
        <input type="checkbox" id="${escapeHtml(options.id)}" class="ao-switch-input" ${
          options.isChecked ? 'checked' : ''
        }/>
        <span class="ao-switch-track" aria-hidden="true"><span class="ao-switch-knob"></span></span>
      </label>`;
}

function renderNotifyTypeSwitches(settings: ArtifactOptimizerSettings): string {
  const switches = NOTIFICATION_TYPE_KEYS.map((key) => {
    const copy = NOTIFICATION_TYPE_COPY[key];
    return renderNotifySwitch({
      id: `ao-notify-type-${key}`,
      title: copy.title,
      hint: copy.hint,
      isChecked: isNotificationTypeEnabled(settings, key),
      isSmall: true,
    });
  }).join('');
  return `
      <div class="ao-notify-types"${
        settings.browserNotifications ? '' : ' data-off=""'
      }>
        ${switches}
      </div>`;
}

const SKELETON_BAR_WIDTHS = ['88%', '72%', '64%', '48%'] as const;

export function renderHydrateBanner(message: string): string {
  return `<div class="ao-hydrate" role="status" aria-live="polite"><span class="ao-spinner" aria-hidden="true"></span><span>${escapeHtml(message)}</span></div>`;
}

function renderSkeletonBars(): string {
  return SKELETON_BAR_WIDTHS.map(
    (width) => `<div class="ao-skel" style="width:${width}"></div>`,
  ).join('');
}

export function renderPanelError(message: string): string {
  return `
    <div class="ao-heading">AWA Toolkit</div>
    <div class="ao-note">${escapeHtml(message)}</div>
  `;
}

export function renderPanelSkeleton(
  message = 'Loading recommendations…',
): string {
  return `
    <div class="ao-heading">AWA Toolkit</div>
    ${renderHydrateBanner(message)}
    <div id="ao-action-plan" class="ao-skel-block">
      <div class="ao-heading">What to do</div>
      ${renderSkeletonBars()}
    </div>
    ${renderSectionDivider()}
    <div class="ao-skel-block">
      ${renderSkeletonBars()}
    </div>
    <div class="ao-actions">
      <button type="button" disabled>Equip Recommended</button>
      <button type="button" class="ao-secondary" disabled>Open Full Panel</button>
    </div>
  `;
}

export function renderModalSkeleton(): string {
  return `
    ${renderHydrateBanner('Loading recommendations…')}
    <div id="ao-action-plan" class="ao-skel-block">
      <div class="ao-heading">What to do</div>
      ${renderSkeletonBars()}
    </div>
    ${renderSectionDivider()}
    <div class="ao-skel-block">${renderSkeletonBars()}</div>
  `;
}

export function formatEquippedLabel(result: OptimizerResult): string {
  if (!result.current) {
    return 'None detected';
  }
  return artifactsForDisplay(result.current)
    .map((artifact) => {
      const isLocked = artifact.slotLocked === true;
      return isLocked
        ? `${artifact.displayName} (locked)`
        : artifact.displayName;
    })
    .join(' + ');
}

const ACTIVITY_LABELS: Record<string, string> = {
  timeOnSite: 'Time on Site',
  steamQuests: 'Steam Quests',
  watchTwitch: 'Watch Twitch',
  dailyCalendar: 'Daily Calendar',
  discordPoll: 'Discord Poll',
  dailyQuests: 'Daily / weekend quests',
  steamCommunityEvent: 'Steam Community Event',
};

const BREAKDOWN_LABELS: Record<string, string> = {
  ...ACTIVITY_LABELS,
  dailyQuests: 'Daily quests',
  weekendQuests: 'Weekend quests',
  battlePassClaims: 'Battle Pass claims',
};

export function breakdownLabel(key: string): string {
  return BREAKDOWN_LABELS[key] ?? key;
}

/**
Plain-text lines for dialogs / notes: `Watch Twitch: 45 → 15 (−30)`.
*/
export function formatArpLossBreakdownLines(
  lines: { key: string; from: number; to: number; delta: number }[],
): string[] {
  return lines.map((line) => {
    const sign = line.delta > 0 ? '−' : '+';
    return `${breakdownLabel(line.key)}: ${String(line.from)} → ${String(line.to)} (${sign}${String(Math.abs(line.delta))})`;
  });
}

function formatBreakdownLine(entry: BreakdownLine): string {
  const parts = [entry.base];
  if (entry.categoryBonus !== 0) {
    parts.push(entry.categoryBonus);
  }
  if (entry.allArpBonus !== 0) {
    parts.push(entry.allArpBonus);
  }
  return parts.length === 1
    ? `~${entry.total} ARP`
    : `~${entry.total} (${parts.join(' + ')})`;
}

export function renderBreakdown(result: OptimizerResult['best']): string {
  if (!result) {
    return '';
  }
  const rows = Object.entries(result.breakdown)
    .filter(([, entry]) => entry.total !== 0)
    .map(
      ([k, entry]) =>
        `<div class="ao-row ao-muted">${escapeHtml(breakdownLabel(k))}: ${formatBreakdownLine(entry)}</div>`,
    )
    .join('');
  return `
    ${
      result.activeSetNames.length > 0
        ? `<div class="ao-row"><strong>Set:</strong> ${escapeHtml(result.activeSetNames.join(', '))}</div>`
        : ''
    }
    <div class="ao-row">Estimated lock-window ARP: <strong>${result.weeklyArp}</strong></div>
    ${
      result.marketplaceSavingsArp > 0
        ? `<div class="ao-row">Market savings: <strong>${result.marketplaceSavingsArp}</strong></div>`
        : ''
    }
    <div class="ao-row">All ARP multiplier: <strong>${(
      result.allArpPct * 100
    ).toFixed(0)}%</strong></div>
    <details>
      <summary class="ao-muted">Breakdown</summary>
      ${rows}
    </details>
  `;
}

export function renderTextLink(
  label: string,
  url: string,
  dateAccessed?: string,
): string {
  const accessedSuffix = dateAccessed ? ` (on ${dateAccessed})` : '';
  return `<a class="ao-text-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>${accessedSuffix}`;
}

/**
Compact local datetime for credit stamps (`2026-11-28 14:00`).
*/
function formatCreditDateTime(iso: string): string | undefined {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return;
  }
  const date = new Date(ms);
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const minute = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day} ${hour}:${minute}`;
}

export function renderCredits(options?: {
  compact?: boolean;
  /**
  Latest ASCE sample time (ISO). Shown dynamically next to the ASCE credit.
  */
  asceUpdatedAt?: string;
}): string {
  if (CREDIT_SOURCES.length === 0) {
    return '';
  }

  const asceStamp =
    options?.asceUpdatedAt === undefined
      ? undefined
      : formatCreditDateTime(options.asceUpdatedAt);

  const sourceLinks = CREDIT_SOURCES.map((source) => {
    const dateAccessed = source.id === 'asce' ? asceStamp : source.dateAccessed;
    return renderTextLink(source.label, source.url, dateAccessed);
  }).join(', ');

  if (options?.compact) {
    return `<div class="ao-muted ao-credit">Sources: ${sourceLinks}</div>`;
  }

  const detailLinks = CREDIT_SOURCES.flatMap((source) => source.links ?? [])
    .map((link) => renderTextLink(link.label, link.url))
    .join(', ');
  const details = detailLinks ? ` · ${detailLinks}` : '';
  return `<div class="ao-muted ao-credit">Sources: ${sourceLinks}${details}</div>`;
}

/**
Notes already covered by the action plan — keep market / inventory extras only.
*/
export function renderMarketplaceDiscountPriorityBlock(
  result: OptimizerResult,
): string {
  const hint = result.marketplaceDiscountPriority;
  if (!hint?.pending || !hint.note) {
    return '';
  }
  const lossLines = hint.arpLossLines ?? [];
  const breakdown =
    lossLines.length > 0
      ? `<details>
      <summary class="ao-muted">ARP loss breakdown (~${String(hint.arpDelta)} total)</summary>
      ${formatArpLossBreakdownLines(lossLines)
        .map((line) => `<div class="ao-row ao-muted">${escapeHtml(line)}</div>`)
        .join('')}
    </details>`
      : '';
  return `<div class="ao-note ao-marketplace-discount-priority">
    <div>${escapeHtml(hint.note)}</div>
    ${breakdown}
  </div>`;
}

export function renderVaultDiscountBlock(result: OptimizerResult): string {
  const priority = renderMarketplaceDiscountPriorityBlock(result);
  const hint = result.vaultDiscount;
  if (!hint || hint.dismissed || !hint.note) {
    return priority;
  }
  const vault = `<div class="ao-note ao-vault-discount">
    <div>${escapeHtml(hint.note)}</div>
    <div class="ao-note-actions">
      <button type="button" class="ao-secondary" data-ao-dismiss-vault="${escapeHtml(hint.cycleId)}">Skip vault discount</button>
    </div>
  </div>`;
  return priority ? `${priority}${vault}` : vault;
}

function renderVaultDiscountRestore(result: OptimizerResult): string {
  if (!result.vaultDiscount?.dismissed) {
    return '';
  }
  return `<div class="ao-row">
    Game Vault discount recs skipped for this rotation
    <button type="button" class="ao-secondary" data-ao-restore-vault>Restore</button>
  </div>`;
}

function renderTwitchPickRuleList(order: readonly TwitchPickRule[]): string {
  const items = order
    .map(
      (rule, index) => `
    <li class="ao-pick-rule" data-rule="${escapeHtml(rule)}">
      <span class="ao-pick-rule-label">${escapeHtml(TWITCH_PICK_RULE_LABELS[rule])}</span>
      <button type="button" class="ao-secondary ao-pick-rule-move" data-ao-pick-move="up" ${
        index === 0 ? 'disabled' : ''
      } aria-label="Move up">↑</button>
      <button type="button" class="ao-secondary ao-pick-rule-move" data-ao-pick-move="down" ${
        index === order.length - 1 ? 'disabled' : ''
      } aria-label="Move down">↓</button>
    </li>`,
    )
    .join('');
  return `<ol id="ao-twitch-pick-rules" class="ao-pick-rules">${items}</ol>`;
}

/**
Preferred / never-watch / pick order / title pattern — shared by Advanced and
the Twitch settings popup.
*/
export function renderTwitchSettingsFieldsHtml(
  settings: ArtifactOptimizerSettings,
): string {
  return `
      <div class="ao-heading">Twitch account</div>
      <div class="ao-muted">Needed for follows, stream titles, and title-match rules. Opens Twitch Device Code authorize once.</div>
      ${renderTwitchAuthControlsHtml({ settings: true })}
      <div class="ao-heading">Open stream priority</div>
      <div class="ao-muted">Reorder rules (↑↓). Never watch always excludes; random always last. Preferred uses the Preferred streams list below.</div>
      ${renderTwitchPickRuleList(settings.twitchPickRuleOrder)}
      <div class="ao-heading">Preferred stream title pattern</div>
      <div class="ao-muted">Case-insensitive RegExp for title-match rules (needs Twitch connect for titles). Default <code>drops</code>. Blank skips those rules.</div>
      <input type="text" id="ao-twitch-title-pattern" class="ao-textarea" value="${escapeHtml(settings.twitchTitlePreferPattern)}" placeholder="drops"/>
      <div class="ao-heading">Preferred streams</div>
      <div class="ao-muted">One login per line. Used by the Preferred rule in Open stream priority (top to bottom when that rule runs).</div>
      <textarea id="ao-preferred-twitch" class="ao-textarea" rows="4" placeholder="ludwig">${escapeHtml(settings.preferredTwitchStreamers.join('\n'))}</textarea>
      <div class="ao-heading">Never watch streams</div>
      <div class="ao-muted">One login per line. These channels are never opened — including when they appear on the preferred list.</div>
      <textarea id="ao-blocked-twitch" class="ao-textarea" rows="4" placeholder="example_channel">${escapeHtml(settings.blockedTwitchStreamers.join('\n'))}</textarea>
  `;
}

async function applyVaultDiscountDismiss(cycleId: string): Promise<void> {
  await saveArtifactSettings({ vaultDiscountDismissedCycle: cycleId });
}

async function restoreVaultDiscountRecs(): Promise<void> {
  await saveArtifactSettings({ vaultDiscountDismissedCycle: '' });
}

export function bindVaultDiscountActions(
  root: ParentNode,
  onChanged: () => void | Promise<void>,
): void {
  const dismiss = root.querySelector<HTMLButtonElement>(
    '[data-ao-dismiss-vault]',
  );
  dismiss?.addEventListener('click', () => {
    const cycleId = dismiss.dataset.aoDismissVault;
    if (!cycleId) {
      return;
    }
    void applyVaultDiscountDismiss(cycleId).then(() => onChanged());
  });
  root
    .querySelector('[data-ao-restore-vault]')
    ?.addEventListener('click', () => {
      void restoreVaultDiscountRecs().then(() => onChanged());
    });
}

export function supplementalNotes(notes: string[]): string[] {
  return notes.filter((note) => {
    if (/Battle Pass ARP Boost/i.test(note)) {
      return false;
    }
    if (
      /All-ARP%/i.test(note) &&
      /community|unlocked by community/i.test(note)
    ) {
      return false;
    }
    if (/^~\d+\s*ARP\b/i.test(note)) {
      return false;
    }
    return true;
  });
}

function renderCommunityEventBlock(
  siteState: SiteState | undefined,
  options?: { detailed?: boolean },
): string {
  const event = siteState?.communityEvent;
  if (!event?.isLive) {
    return '';
  }
  const title = escapeHtml(event.title ?? 'Steam Community Event');
  const pendingParts = describeCommunityEventPendingParts(event);
  const pending = `<strong>${escapeHtml(pendingParts.text)}</strong>`;
  const lines = [
    `<div><strong>${title}</strong></div>`,
    `<div>${event.personalHours}h played · ${pending}</div>`,
  ];
  if (pendingParts.later) {
    lines.push(`<div class="ao-muted">${escapeHtml(pendingParts.later)}</div>`);
  }
  if (options?.detailed) {
    const awardParts: string[] = [];
    if (event.awardedArp > 0) {
      awardParts.push(`${event.awardedArp} on event page`);
    }
    if ((event.receivedArpFromLog ?? 0) > 0) {
      awardParts.push(`${event.receivedArpFromLog} in ARP Log`);
    }
    if (awardParts.length > 0) {
      lines.push(
        `<div class="ao-muted">Awarded: ${awardParts.join(' · ')}</div>`,
      );
    }
  }
  lines.push(`<div>${renderTextLink('Open event', event.url)}</div>`);
  return `<div class="ao-note">${lines.join('')}</div>`;
}

function renderBattlePassBlock(
  siteState: SiteState | undefined,
  options: { showClaimAll?: boolean; shouldSkipArpBoosts?: boolean } = {},
): string {
  const bp = siteState?.battlePass;
  if (!bp) {
    return '';
  }
  const remaining = battlePassRemainingMs(bp);
  let endsPart = '';
  if (remaining !== undefined) {
    endsPart = ` · ends in ${formatMs(remaining)}`;
  } else if (bp.endsInText) {
    endsPart = ` · ends in ${escapeHtml(bp.endsInText)}`;
  }
  const lines: string[] = [
    `<div><strong>Battle Pass</strong> · ${bp.tokens ?? '?'} / ${bp.tokensMax ?? '?'} tokens${endsPart}</div>`,
  ];
  if (bp.needsStart === true) {
    lines.push(
      '<div><strong>Not started</strong> — Start required before ARP progresses this season</div>',
    );
  } else if (bp.readyToClaim > 0) {
    const arpBoostPart =
      bp.readyToClaimArp > 0 ? ` (${bp.readyToClaimArp} ARP Boost)` : '';
    lines.push(
      `<div><strong>${bp.readyToClaim} ready to claim</strong>${arpBoostPart}</div>`,
    );
  }
  if (options.showClaimAll === true) {
    const skipArp =
      options.shouldSkipArpBoosts === true ? ' data-skip-arp="1"' : '';
    lines.push(
      `<div class="ao-note-actions"><button type="button" class="ao-claim-btn"${skipArp}>${battlePassClaimButtonLabel(options.shouldSkipArpBoosts === true)}</button></div>`,
    );
  }
  lines.push(`<div>${renderTextLink('Open Battle Pass', bp.url)}</div>`);
  return `<div class="ao-note">${lines.join('')}</div>`;
}

export function renderCooldownBlock(
  settings: ArtifactOptimizerSettings,
  slotLocks?: Partial<Record<1 | 2 | 3, boolean>>,
): string {
  // Only show slots the Showroom currently marks locked. GM timers alone are
  // not enough — that was painting 22h leftovers after slots had unlocked.
  if (!slotLocks) {
    return '';
  }
  const lockedSlots = ([1, 2, 3] as const).filter(
    (position) => slotLocks[position] === true,
  );
  if (lockedSlots.length === 0) {
    return '';
  }
  const lockParts = formatLockedSlotParts(settings, lockedSlots, slotLocks);
  // Sticky-lock FAQ lives on the caution when an equip needs free slots.
  // Account actions auto-unstick on Refresh; don't nag in the cooldown line.
  return `<div class="ao-note">24h slot cooldown: ${lockParts.join(', ')}</div>`;
}

function renderArpLogCard(siteState: SiteState | undefined): string {
  const arp = siteState?.arpLog;
  if (!arp) {
    return '';
  }
  const when = new Date(arp.scrapedAt).toLocaleString();
  const redeemable = arp.redeemableArp?.toLocaleString() ?? '?';
  const today =
    arp.todayDelta === undefined
      ? ''
      : `<div>Today so far: <strong>+${arp.todayDelta}</strong> ARP</div>`;
  const recent = arp.recent
    .slice(0, 5)
    .map(
      (entry) =>
        `<div class="ao-muted">${escapeHtml(entry.action)} · ${entry.arp}</div>`,
    )
    .join('');
  return `<div class="ao-note">
      <div><strong>ARP Log</strong> · scraped ${escapeHtml(when)}</div>
      <div>Redeemable: <strong>${redeemable}</strong></div>
      ${today}
      ${recent ? `<div style="margin-top:6px">Recent:</div>${recent}` : ''}
    </div>`;
}

function renderActivityCapsCard(siteState: SiteState | undefined): string {
  if (!siteState) {
    return '';
  }
  const caps = siteState.caps;
  const rows = (Object.keys(ACTIVITY_LABELS) as ActivityKey[])
    .map((key) => {
      const status = caps[key];
      if (status === 'unknown') {
        return '';
      }
      const label = ACTIVITY_LABELS[key] ?? key;
      const word = status === 'available' ? 'available' : 'done / capped';
      const tone = status === 'available' ? '' : ' ao-muted';
      return `<div class="${tone.trim()}">${escapeHtml(label)} · ${word}</div>`;
    })
    .filter(Boolean);
  if (rows.length === 0) {
    return '';
  }
  const updated = siteState.capsScrapedAt
    ? ` · ${escapeHtml(new Date(siteState.capsScrapedAt).toLocaleString())}`
    : '';
  return `<div class="ao-note">
      <div><strong>Activity caps</strong>${updated}</div>
      ${rows.join('')}
    </div>`;
}

export function renderStatusSection(
  settings: ArtifactOptimizerSettings,
  siteState: SiteState | undefined,
  options: {
    slotLocks?: Partial<Record<1 | 2 | 3, boolean>>;
    showBattlePassClaimAll?: boolean;
    shouldSkipArpBoosts?: boolean;
  } = {},
): string {
  const cards = [
    renderBattlePassBlock(siteState, {
      showClaimAll: options.showBattlePassClaimAll === true,
      shouldSkipArpBoosts: options.shouldSkipArpBoosts === true,
    }),
    renderCommunityEventBlock(siteState, { detailed: true }),
    renderCooldownBlock(settings, options.slotLocks),
    renderActivityCapsCard(siteState),
    renderArpLogCard(siteState),
  ].filter(Boolean);
  if (cards.length === 0) {
    return '';
  }
  return `
    <div class="ao-heading">Status</div>
    ${cards.join('')}
  `;
}

export function formatSwapMessage(result: OptimizerResult): string {
  if (result.dailySwap) {
    return `<div class="ao-row">${wrapArtifactNames(result.dailySwap.reason)}</div>`;
  }
  const currentIds = new Set(
    (result.current?.artifacts ?? []).map((a) => a.instanceId),
  );
  const bestIds = new Set(
    (result.best?.artifacts ?? []).map((a) => a.instanceId),
  );
  const isMatch =
    bestIds.size > 0 &&
    bestIds.size === currentIds.size &&
    bestIds.isSubsetOf(currentIds);
  if (isMatch) {
    return `<div class="ao-row ao-muted">Current loadout matches the recommendation.</div>`;
  }
  return (result.current?.artifacts.length ?? 0) < 3
    ? `<div class="ao-row ao-muted">Equipped slots are incomplete (${result.current?.artifacts.length ?? 0}/3) — use Equip Recommended to fill empty slots.</div>`
    : `<div class="ao-row ao-muted">Could not compute a single-piece swap — use Equip Recommended.</div>`;
}

export function renderUpgradePath(
  upgrades: UpgradeSuggestion[],
  fragments: number,
  options: { shouldShowUpgradeButtons?: boolean } = {},
): string {
  if (upgrades.length === 0) {
    return `<div class="ao-row ao-muted">No ARP upgrades left on owned artifacts.</div>`;
  }
  const shouldShowUpgradeButtons = options.shouldShowUpgradeButtons !== false;
  const seenAffordable = new Set<number>();
  let hasReachedSave = false;
  return upgrades
    .map((upgrade) => {
      const step = `${TIER_LABELS[upgrade.fromTier]} → ${TIER_LABELS[upgrade.toTier]}`;
      const gain = `+${upgrade.arpGain} ARP/mo`;
      if (upgrade.isAffordable) {
        const isFirstAffordable = !seenAffordable.has(
          upgrade.artifact.instanceId,
        );
        seenAffordable.add(upgrade.artifact.instanceId);
        const verb = isFirstAffordable ? 'Upgrade' : 'Then';
        const button =
          shouldShowUpgradeButtons && isFirstAffordable
            ? `<button type="button" class="ao-upgrade-btn" data-id="${upgrade.artifact.instanceId}">Upgrade</button>`
            : '';
        return `
        <div class="ao-row">
          ${verb} <strong>${wrapArtifactNames(upgrade.artifact.displayName)}</strong>
          ${step}
          (${upgrade.fragmentCost} frag, ${gain}, ${upgrade.efficiency.toFixed(1)} ARP/frag)
          ${button}
        </div>`;
      }
      if (!hasReachedSave) {
        hasReachedSave = true;
        return `
        <div class="ao-row ao-muted">
          Save for <strong>${wrapArtifactNames(upgrade.artifact.displayName)}</strong>
          ${step}
          (need ${upgrade.fragmentCost}, have ${fragments}, ${gain})
        </div>`;
      }
      return `
        <div class="ao-row ao-muted">
          Then <strong>${wrapArtifactNames(upgrade.artifact.displayName)}</strong>
          ${step}
          (${upgrade.fragmentCost} frag, ${gain})
        </div>`;
    })
    .join('');
}

export function renderResultBody(
  result: OptimizerResult,
  snapshot: ArtifactSnapshot | undefined,
  settings: ArtifactOptimizerSettings,
  siteState: SiteState | undefined,
  options: {
    isHydrating?: boolean;
    achievements?: AchievementSnapshot | undefined;
    achievementSettings?: AchievementSettings;
    achievementCooldowns?: AutomationCooldowns;
  } = {},
): string {
  const scrapedAt = snapshot?.scrapedAt
    ? new Date(snapshot.scrapedAt).toLocaleString()
    : 'never';
  const fragments = settings.manualFragments ?? snapshot?.fragments ?? 0;
  const hydrateBanner = options.isHydrating
    ? renderHydrateBanner('Updating in the background…')
    : '';

  const extras = supplementalNotes(result.notes)
    .map((n) => `<div class="ao-note">${wrapArtifactNames(n)}</div>`)
    .join('');
  const vaultDiscount = renderVaultDiscountBlock(result);
  const hasMarketDiscountLoadout =
    (result.marketDiscountLoadout?.marketDiscountPct ?? 0) >= 0.1 ||
    (result.marketplaceDiscountPriority?.pending === true &&
      (result.marketDiscountLoadout?.marketDiscountPct ?? 0) > 0);

  const areActionsEnabled = areAccountActionsEnabled(settings);
  const areAchievementsOn = areAchievementsEnabled(settings);
  const achievementSettings =
    options.achievementSettings ?? defaultAchievementSettings;
  const achievementsHtml = renderAchievementsPanel({
    snapshot: options.achievements,
    settings: achievementSettings,
    isEnabled: areAchievementsOn,
    ...(options.achievementCooldowns !== undefined && {
      cooldowns: options.achievementCooldowns,
    }),
  });
  const upgrades = renderUpgradePath(result.upgrades, fragments, {
    shouldShowUpgradeButtons: areActionsEnabled,
  });

  const swap = formatSwapMessage(result);
  const status = renderStatusSection(settings, siteState, {
    ...(snapshot?.slotLocks !== undefined && {
      slotLocks: snapshot.slotLocks,
    }),
    showBattlePassClaimAll:
      areActionsEnabled &&
      shouldShowBattlePassClaimAll(
        siteState?.battlePass,
        result.deferBattlePassClaims === true,
      ),
    shouldSkipArpBoosts: shouldSkipArpInBattlePassClaimAll(
      siteState?.battlePass,
      result.deferBattlePassClaims === true,
    ),
  });
  const equippedLabel = formatEquippedLabel(result);

  const activityToggles = (
    Object.keys(settings.activities) as (keyof typeof settings.activities)[]
  )
    .map((key) => {
      const a = settings.activities[key];
      const label = ACTIVITY_LABELS[key] ?? key;
      return `
        <label class="ao-toggle">
          <input type="checkbox" data-activity="${key}" ${a.enabled ? 'checked' : ''}/>
          ${label} <span class="ao-muted">(freq)</span>
          <input type="number" min="0" max="2" step="0.1" data-freq="${key}" value="${a.frequency}"/>
        </label>`;
    })
    .join('');

  const achievementsBodyClass = areAchievementsOn ? '' : ' ao-body--off';
  const achievementsSettingsHtml = isAchievementsHelperFeatureEnabled
    ? `<div class="ao-notify">
      ${renderAchievementHelperSwitch(areAchievementsOn)}
      <div class="ao-body${achievementsBodyClass}">
        ${renderAchievementAutoControls(achievementSettings)}
      </div>
    </div>`
    : '';

  return `
    <div class="ao-notify">
      ${renderNotifySwitch({
        id: 'ao-account-actions',
        title: 'Account actions',
        hint: 'Equip artifacts, upgrade, and claim Battle Pass for you. Use at your own risk.',
        isChecked: areActionsEnabled,
      })}
      <div class="ao-account-action-subs"${
        areActionsEnabled ? '' : ' data-off=""'
      }>
        ${renderNotifySwitch({
          id: 'ao-auto-equip',
          title: 'Auto-equip recommended',
          hint: 'Equips ready swaps (and deferred “Equip in …” when the wait ends) without asking. Aggressive — starts 24h locks on its own.',
          isChecked: settings.autoEquipArtifacts,
          isSmall: true,
        })}
      </div>
    </div>
    <div class="ao-notify">
      ${renderNotifySwitch({
        id: 'ao-marketplace-discount-priority',
        title: 'Marketplace discount prioritization',
        hint: hasMarketDiscountLoadout
          ? 'Equips your ≥10% discount set, then turns off after.'
          : 'Needs a ≥10% discount set (Stanley Excavation or Light Warping Platinum).',
        isChecked: settings.marketplaceDiscountPriorityPending,
      })}
    </div>
    ${achievementsSettingsHtml}
    <div class="ao-notify">
      ${renderNotifySwitch({
        id: 'ao-browser-notifications',
        title: 'Desktop notifications',
        hint: 'Master switch. Turning this on asks the browser for permission.',
        isChecked: settings.browserNotifications,
      })}
      ${renderNotifyTypeSwitches(settings)}
    </div>
    ${hydrateBanner}
    ${achievementsHtml}
    <div class="ao-muted">Inventory snapshot: ${scrapedAt} · Fragments: ${String(fragments)}</div>
    ${vaultDiscount}
    ${extras}
    ${renderSectionDivider()}
    <div class="ao-heading">Recommended loadout</div>
    <div class="ao-row"><strong>${wrapArtifactNames(comboLabel(result.best))}</strong></div>
    ${renderBreakdown(result.best)}
    <div class="ao-heading">Currently equipped</div>
    <div class="ao-row">${wrapArtifactNames(equippedLabel)}</div>
    ${result.current ? renderBreakdown(result.current) : ''}
    <div class="ao-heading">Suggested swap</div>
    ${swap}
    <div class="ao-heading">Upgrade priority</div>
    ${upgrades}
    ${status}
    <details class="ao-advanced">
      <summary>Advanced / manual overrides</summary>
      <div class="ao-heading">Activity profile</div>
      ${renderVaultDiscountRestore(result)}
      ${activityToggles}
      <div class="ao-row">
        Target Game Vault purchase (ARP):
        <input type="number" id="ao-vault-price" min="0" step="1" value="${settings.pendingVaultPurchaseArp}"/>
      </div>
      <div class="ao-row">
        Manual fragment override (blank = scraped):
        <input type="number" id="ao-manual-frags" min="0" step="1" value="${String(
          settings.manualFragments,
        )}" placeholder="auto"/>
      </div>
      ${renderTwitchSettingsFieldsHtml(settings)}
      <div class="ao-heading">UTC daily cutoff</div>
      <div class="ao-muted">Hours before 00:00 UTC to keep free for Twitch / Time on Site. Raise this if a 24h All-ARP% lock would leave too little time after it ends (a +1 community bump is not worth squeezing Twitch).</div>
      <div class="ao-row">
        <input type="number" id="ao-utc-daily-cutoff" min="0" max="${MAX_UTC_DAILY_END_BUFFER_HOURS}" step="0.5" value="${settings.utcDailyEndBufferHours}"/>
      </div>
      <div class="ao-heading">Manual artifacts</div>
      <div class="ao-muted">Only needed if auto-scrape fails.</div>
      <div class="ao-row">
        <select id="ao-manual-family">
          ${ARTIFACTS.map((a) => `<option value="${a.id}">${a.id}</option>`).join('')}
        </select>
        <select id="ao-manual-tier">
          ${Object.entries(TIER_LABELS)
            .map(([k, v]) => `<option value="${k}">${v}</option>`)
            .join('')}
        </select>
        <button type="button" id="ao-add-manual">Add</button>
      </div>
      <div id="ao-manual-list" class="ao-row">
        ${
          settings.manualArtifacts.length === 0
            ? '<span class="ao-muted">None</span>'
            : settings.manualArtifacts
                .map(
                  (m, index) =>
                    `<div>${m.familyId} @ ${TIER_LABELS[m.tier]}
                      <button type="button" class="ao-remove-manual ao-secondary" data-index="${index}">Remove</button>
                     </div>`,
                )
                .join('')
        }
      </div>
    </details>
  `;
}

import { GM } from '$';

import { didConfirmAoDialog, showAoAlert, showAoToast } from '../ui/dialog';
import {
  clearTwitchAuthSession,
  getTwitchAuthStatus,
  pollTwitchDeviceToken,
  startTwitchDeviceCode,
} from './auth';
import {
  TWITCH_MANUAL_REFRESH_COOLDOWN_MS,
  TWITCH_MANUAL_REFRESH_MIN_AGE_MS,
} from './constants';
import {
  clearTwitchFollowsCache,
  refreshFollowedTwitchLoginsIfOlderThan,
} from './follows';
import { refreshTwitchStreamTitlesIfOlderThan } from './streams';
import { refreshAwaTwitchTeamRosters } from './teams';

export type TwitchAuthPaintRoot = ParentNode;

const manualRefreshGate: {
  lastAt: number;
  timer: ReturnType<typeof setTimeout> | undefined;
} = {
  lastAt: 0,
  timer: undefined,
};

function manualRefreshCooldownRemainingMs(): number {
  return Math.max(
    0,
    manualRefreshGate.lastAt + TWITCH_MANUAL_REFRESH_COOLDOWN_MS - Date.now(),
  );
}

function refreshButtonTitle(isCoolingDown: boolean): string {
  if (isCoolingDown) {
    const seconds = Math.ceil(manualRefreshCooldownRemainingMs() / 1000);
    return `Wait ${seconds}s before refreshing again`;
  }
  return 'Refresh follows & titles if older than 5 minutes (once per minute)';
}

function syncRefreshButtonCooldown(root: TwitchAuthPaintRoot): void {
  const refresh = root.querySelector<HTMLButtonElement>('#ao-twitch-refresh');
  if (!refresh || refresh.hidden) {
    return;
  }
  const remaining = manualRefreshCooldownRemainingMs();
  refresh.disabled = remaining > 0;
  refresh.title = refreshButtonTitle(remaining > 0);
  if (manualRefreshGate.timer !== undefined) {
    clearTimeout(manualRefreshGate.timer);
    manualRefreshGate.timer = undefined;
  }
  if (remaining > 0) {
    manualRefreshGate.timer = setTimeout(
      () => {
        manualRefreshGate.timer = undefined;
        syncRefreshButtonCooldown(root);
      },
      Math.min(remaining, 1000),
    );
  }
}

export interface TwitchAuthBindOptions {
  onConnected?: () => void;
  /**
  Logins to refresh titles for (page list). Empty → invalidate stale title
  cache only so the next paint/Open stream refetches.
  */
  titleLogins?: () => readonly string[];
  /**
  After a manual refresh that updated something — re-paint titles/badges.
  */
  onRefreshed?: () => void;
}

function authControls(root: TwitchAuthPaintRoot): {
  status: HTMLElement | undefined;
  identity: HTMLElement | undefined;
  connect: HTMLButtonElement | undefined;
  disconnect: HTMLButtonElement | undefined;
  refresh: HTMLButtonElement | undefined;
} {
  const status =
    root.querySelector<HTMLElement>('#ao-twitch-auth-status') ?? undefined;
  return {
    status,
    identity:
      status?.closest<HTMLElement>('.ao-twitch-auth-identity') ?? undefined,
    connect:
      root.querySelector<HTMLButtonElement>('#ao-twitch-connect') ?? undefined,
    disconnect:
      root.querySelector<HTMLButtonElement>('#ao-twitch-disconnect') ??
      undefined,
    refresh:
      root.querySelector<HTMLButtonElement>('#ao-twitch-refresh') ?? undefined,
  };
}

function authRowElement(root: TwitchAuthPaintRoot): Element | undefined {
  return root.querySelector('#ao-twitch-auth-row') ?? undefined;
}

function isCompactAuthRow(root: TwitchAuthPaintRoot): boolean {
  return (
    authRowElement(root)?.classList.contains('ao-twitch-auth-compact') === true
  );
}

function isSettingsAuthRow(root: TwitchAuthPaintRoot): boolean {
  return (
    authRowElement(root)?.classList.contains('ao-twitch-auth-settings') === true
  );
}

function connectedStatusLabel(
  login: string,
  isCompact: boolean,
  isSettings: boolean,
): string {
  if (isCompact) {
    return `Twitch: ${login}`;
  }
  if (isSettings) {
    return `Connected as: ${login}`;
  }
  return `Twitch account: ${login}`;
}

function paintConnectedAuth(
  root: TwitchAuthPaintRoot,
  login: string,
  controls: ReturnType<typeof authControls>,
): void {
  const { status, identity, connect, disconnect, refresh } = controls;
  if (!status || !connect || !disconnect) {
    return;
  }
  status.hidden = false;
  if (identity) {
    identity.hidden = false;
  }
  // Helix login from Device Code — Twitch account for follows/titles, not AWA.
  status.textContent = connectedStatusLabel(
    login,
    isCompactAuthRow(root),
    isSettingsAuthRow(root),
  );
  status.title =
    'Twitch login used for follows, titles, and Open stream — not your AWA username';
  status.classList.remove('ao-muted', 'ao-twitch-auth-disconnected');
  status.classList.add('ao-twitch-auth-connected');
  connect.hidden = true;
  disconnect.hidden = false;
  if (!refresh) {
    return;
  }
  refresh.hidden = false;
  syncRefreshButtonCooldown(root);
}

function paintDisconnectedAuth(
  root: TwitchAuthPaintRoot,
  controls: ReturnType<typeof authControls>,
): void {
  const { status, identity, connect, disconnect, refresh } = controls;
  if (!status || !connect || !disconnect) {
    return;
  }
  const isCompact = isCompactAuthRow(root);
  if (isCompact) {
    status.textContent = '';
    status.hidden = true;
    // Hide the empty identity pill — status + refresh are both hidden.
    if (identity) {
      identity.hidden = true;
    }
  } else {
    status.textContent = 'Not connected';
    status.hidden = false;
    if (identity) {
      identity.hidden = false;
    }
  }
  status.removeAttribute('title');
  status.classList.add('ao-muted', 'ao-twitch-auth-disconnected');
  status.classList.remove('ao-twitch-auth-connected');
  connect.hidden = false;
  disconnect.hidden = true;
  if (!refresh) {
    return;
  }
  refresh.hidden = true;
  refresh.disabled = true;
}

export async function paintTwitchAuthStatus(
  root: TwitchAuthPaintRoot,
): Promise<void> {
  const controls = authControls(root);
  if (!controls.status || !controls.connect || !controls.disconnect) {
    return;
  }
  const auth = await getTwitchAuthStatus();
  if (auth.connected) {
    paintConnectedAuth(root, auth.login, controls);
    return;
  }
  paintDisconnectedAuth(root, controls);
}

/**
Repaint every mounted Twitch auth row (page bar, Advanced, settings popup).
*/
export async function paintAllTwitchAuthStatuses(): Promise<void> {
  const rows = [...document.querySelectorAll('.ao-twitch-auth-mount')];
  const roots = new Set<ParentNode>();
  for (const row of rows) {
    const host =
      row.closest(
        '#ao-twitch-page-auth, #ao-twitch-settings, details.ao-advanced',
      ) ??
      row.parentElement ??
      row;
    roots.add(host);
  }
  await Promise.all([...roots].map((mount) => paintTwitchAuthStatus(mount)));
}

export async function handleTwitchConnect(
  root: TwitchAuthPaintRoot,
  options: TwitchAuthBindOptions = {},
): Promise<void> {
  const connect = root.querySelector<HTMLButtonElement>('#ao-twitch-connect');
  if (connect) {
    connect.disabled = true;
    connect.textContent = 'Connecting…';
  }
  try {
    const device = await startTwitchDeviceCode();
    await GM.openInTab(device.verificationUri, { active: true });
    showAoToast(`Enter ${device.userCode} on Twitch — waiting…`);
    const session = await pollTwitchDeviceToken(device);
    void refreshAwaTwitchTeamRosters();
    showAoToast(`Connected as: ${session.login}`);
    await paintAllTwitchAuthStatuses();
    options.onConnected?.();
  } catch (error) {
    console.warn('[AWA Toolkit] Twitch connect failed', error);
    await showAoAlert(
      error instanceof Error
        ? error.message
        : 'Twitch connect failed. Try again.',
      'Twitch connect',
    );
    await paintAllTwitchAuthStatuses();
  } finally {
    if (connect) {
      connect.disabled = false;
      connect.textContent = isCompactAuthRow(root)
        ? 'Connect'
        : 'Connect Twitch';
    }
  }
}

export async function handleTwitchDisconnect(): Promise<void> {
  const didConfirm = await didConfirmAoDialog(
    'Disconnect Twitch? Stream titles and follow priority will stop until you connect again.',
    { title: 'Disconnect Twitch?', confirmLabel: 'Disconnect' },
  );
  if (!didConfirm) {
    return;
  }
  await clearTwitchAuthSession();
  await clearTwitchFollowsCache();
  showAoToast('Twitch disconnected');
  await paintAllTwitchAuthStatuses();
}

function minutesLabel(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  return minutes === 1 ? '1m' : `${minutes}m`;
}

export async function handleTwitchCacheRefresh(
  root: TwitchAuthPaintRoot,
  options: TwitchAuthBindOptions = {},
): Promise<void> {
  const cooldownRemaining = manualRefreshCooldownRemainingMs();
  if (cooldownRemaining > 0) {
    showAoToast(
      `Wait ${Math.ceil(cooldownRemaining / 1000)}s before refreshing again`,
    );
    syncRefreshButtonCooldown(root);
    return;
  }

  manualRefreshGate.lastAt = Date.now();
  syncRefreshButtonCooldown(root);

  try {
    const logins = options.titleLogins?.() ?? [];
    const [follows, titles] = await Promise.all([
      refreshFollowedTwitchLoginsIfOlderThan(TWITCH_MANUAL_REFRESH_MIN_AGE_MS),
      refreshTwitchStreamTitlesIfOlderThan(
        logins,
        TWITCH_MANUAL_REFRESH_MIN_AGE_MS,
      ),
    ]);

    if (follows === 'disconnected' && titles === 'disconnected') {
      await showAoAlert(
        'Connect Twitch first to refresh follows and titles.',
        'Twitch refresh',
      );
      await paintTwitchAuthStatus(root);
      return;
    }

    const didUpdate = follows === 'refreshed' || titles === 'refreshed';
    if (!didUpdate) {
      showAoToast(
        `Follows & titles already fresh (<${minutesLabel(TWITCH_MANUAL_REFRESH_MIN_AGE_MS)})`,
      );
      return;
    }

    const parts: string[] = [];
    if (follows === 'refreshed') {
      parts.push('follows');
    }
    if (titles === 'refreshed') {
      parts.push(logins.length > 0 ? 'titles' : 'title cache');
    }
    showAoToast(`Updated ${parts.join(' + ')}`);
    options.onRefreshed?.();
  } catch (error) {
    console.warn('[AWA Toolkit] Twitch cache refresh failed', error);
    await showAoAlert(
      error instanceof Error ? error.message : 'Refresh failed. Try again.',
      'Twitch refresh',
    );
  } finally {
    syncRefreshButtonCooldown(root);
  }
}

export function bindTwitchAuthControls(
  root: TwitchAuthPaintRoot,
  options: TwitchAuthBindOptions = {},
): void {
  if (!root.querySelector('#ao-twitch-auth-row')) {
    return;
  }
  void paintTwitchAuthStatus(root);
  root.querySelector('#ao-twitch-connect')?.addEventListener('click', () => {
    void handleTwitchConnect(root, options);
  });
  root.querySelector('#ao-twitch-disconnect')?.addEventListener('click', () => {
    void handleTwitchDisconnect();
  });
  root.querySelector('#ao-twitch-refresh')?.addEventListener('click', () => {
    void handleTwitchCacheRefresh(root, options);
  });
  root.querySelector('#ao-twitch-settings')?.addEventListener('click', () => {
    void import('./settingsPopup').then(({ openTwitchSettingsPopup }) => {
      void openTwitchSettingsPopup();
    });
  });
}

function refreshButtonHtml(): string {
  return `<button type="button" id="ao-twitch-refresh" class="ao-twitch-auth-icon" hidden title="Refresh follows &amp; titles older than 5 minutes (once per minute)" aria-label="Refresh Twitch caches">↻</button>`;
}

function settingsButtonHtml(): string {
  // SVG (not ⚙) so the glyph centers — emoji metrics sit high in the em box.
  return `<button type="button" id="ao-twitch-settings" class="ao-twitch-auth-icon" title="Twitch settings" aria-label="Twitch settings"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7.2 7.2 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.57.23-1.11.54-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.77 8.87a.48.48 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.89 14.52a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.3.59.22l2.39-.96c.5.4 1.05.71 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.57-.23 1.11-.54 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"/></svg></button>`;
}

export function renderTwitchAuthControlsHtml(
  options: { compact?: boolean; settings?: boolean } = {},
): string {
  if (options.compact === true) {
    return `
      <span id="ao-twitch-auth-row" class="ao-twitch-auth-mount ao-twitch-auth-compact">
        <span class="ao-twitch-auth-identity">
          <span id="ao-twitch-auth-status" class="ao-muted">Twitch:…</span>
          ${refreshButtonHtml()}
        </span>
        ${settingsButtonHtml()}
        <button type="button" id="ao-twitch-connect" class="ao-secondary ao-twitch-auth-btn">Connect</button>
        <button type="button" id="ao-twitch-disconnect" class="ao-secondary ao-twitch-auth-btn" hidden>Disconnect</button>
      </span>
    `;
  }
  if (options.settings === true) {
    // No gear (already in settings) — status + Connect/Disconnect only.
    return `
      <div class="ao-row ao-twitch-auth-mount ao-twitch-auth-row ao-twitch-auth-settings" id="ao-twitch-auth-row">
        <span class="ao-twitch-auth-identity ao-twitch-auth-identity-wide">
          <span id="ao-twitch-auth-status" class="ao-muted">Checking Twitch…</span>
        </span>
        <button type="button" id="ao-twitch-connect" class="ao-secondary ao-twitch-auth-btn">Connect Twitch</button>
        <button type="button" id="ao-twitch-disconnect" class="ao-secondary ao-twitch-auth-btn" hidden>Disconnect</button>
      </div>
    `;
  }
  return `
    <div class="ao-row ao-twitch-auth-mount ao-twitch-auth-row" id="ao-twitch-auth-row">
      <span class="ao-twitch-auth-identity">
        <span id="ao-twitch-auth-status" class="ao-muted">Checking…</span>
        ${refreshButtonHtml()}
      </span>
      ${settingsButtonHtml()}
      <button type="button" id="ao-twitch-connect" class="ao-secondary ao-twitch-auth-btn">Connect Twitch</button>
      <button type="button" id="ao-twitch-disconnect" class="ao-secondary ao-twitch-auth-btn" hidden>Disconnect</button>
    </div>
  `;
}

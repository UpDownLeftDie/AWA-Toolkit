import { GM } from '$';

import { showAoAlert, showAoToast } from '../ui/dialog';
import {
  clearTwitchAuthSession,
  getTwitchAuthStatus,
  pollTwitchDeviceToken,
  startTwitchDeviceCode,
} from './auth';
import { clearTwitchFollowsCache } from './follows';
import { refreshAwaTwitchTeamRosters } from './teams';

export interface TwitchAuthUi {
  status?: HTMLElement | null;
  connect?: HTMLButtonElement | null;
  disconnect?: HTMLButtonElement | null;
}

export async function paintTwitchAuthUi(ui: TwitchAuthUi): Promise<void> {
  const { status, connect, disconnect } = ui;
  if (!status || !connect || !disconnect) {
    return;
  }
  const auth = await getTwitchAuthStatus();
  if (auth.connected) {
    status.textContent = `Connected as: ${auth.login}`;
    connect.hidden = true;
    disconnect.hidden = false;
    return;
  }
  status.textContent = 'Twitch not connected';
  connect.hidden = false;
  disconnect.hidden = true;
}

export async function runTwitchConnect(
  ui: TwitchAuthUi,
  onConnected?: () => void | Promise<void>,
): Promise<void> {
  const connect = ui.connect;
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
    await paintTwitchAuthUi(ui);
    await onConnected?.();
  } catch (error) {
    console.warn('[AWA Toolkit] Twitch connect failed', error);
    await showAoAlert(
      error instanceof Error
        ? error.message
        : 'Twitch connect failed. Try again.',
      'Twitch connect',
    );
    await paintTwitchAuthUi(ui);
  } finally {
    if (connect) {
      connect.disabled = false;
      connect.textContent = 'Connect Twitch';
    }
  }
}

export async function runTwitchDisconnect(ui: TwitchAuthUi): Promise<void> {
  const { didConfirmAoDialog } = await import('../ui/dialog');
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
  await paintTwitchAuthUi(ui);
}

export function bindTwitchAuthUi(
  ui: TwitchAuthUi,
  onConnected?: () => void | Promise<void>,
): void {
  if (!ui.status || !ui.connect || !ui.disconnect) {
    return;
  }
  void paintTwitchAuthUi(ui);
  ui.connect.addEventListener('click', () => {
    void runTwitchConnect(ui, onConnected);
  });
  ui.disconnect.addEventListener('click', () => {
    void runTwitchDisconnect(ui);
  });
}

import { getArtifactSettings } from '../settings';
import {
  bindTwitchPickRuleControls,
  didPersistTwitchFormSettings,
} from '../ui/actions';
import { showAoToast } from '../ui/dialog';
import { renderTwitchSettingsFieldsHtml } from '../ui/render';
import {
  ensureOptimizerStyles,
  TWITCH_SETTINGS_ID,
} from '../ui/styles';
import { bindTwitchAuthControls } from './connectUi';

const popupState: {
  keyListener?: (event: KeyboardEvent) => void;
} = {};

function closeTwitchSettingsPopup(): void {
  if (popupState.keyListener) {
    document.removeEventListener('keydown', popupState.keyListener, {
      capture: true,
    });
    delete popupState.keyListener;
  }
  document.querySelector(`#${TWITCH_SETTINGS_ID}`)?.remove();
}

/**
Open the Twitch Open-stream settings dialog (preferred / never-watch / rules /
title pattern). Same fields as Advanced in the full panel.
*/
export async function openTwitchSettingsPopup(): Promise<void> {
  ensureOptimizerStyles();
  closeTwitchSettingsPopup();

  const settings = await getArtifactSettings();
  const root = document.createElement('div');
  root.id = TWITCH_SETTINGS_ID;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Twitch settings');
  root.innerHTML = `
    <div class="ao-dialog-scrim" data-ao-twitch-settings="cancel"></div>
    <div class="ao-dialog">
      <div class="ao-dialog-title">Twitch settings</div>
      <div class="ao-muted">Open stream picker options and Twitch login for follows / titles.</div>
      ${renderTwitchSettingsFieldsHtml(settings)}
      <div class="ao-dialog-actions">
        <button type="button" class="ao-secondary" data-ao-twitch-settings="cancel">Cancel</button>
        <button type="button" data-ao-twitch-settings="save">Save</button>
      </div>
    </div>
  `;

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    closeTwitchSettingsPopup();
  };
  popupState.keyListener = onKeydown;
  document.addEventListener('keydown', onKeydown, { capture: true });

  root.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const action = target.closest<HTMLElement>('[data-ao-twitch-settings]');
    if (!action || !root.contains(action)) {
      return;
    }
    const kind = action.dataset.aoTwitchSettings;
    if (kind === 'cancel') {
      closeTwitchSettingsPopup();
      return;
    }
    if (kind !== 'save') {
      return;
    }
    void (async () => {
      const didSave = await didPersistTwitchFormSettings(root);
      if (!didSave) {
        return;
      }
      closeTwitchSettingsPopup();
      showAoToast('Twitch settings saved.');
    })();
  });

  document.body.append(root);
  bindTwitchAuthControls(root);
  bindTwitchPickRuleControls(root);
  root.querySelector<HTMLButtonElement>('#ao-twitch-connect')?.focus();
}

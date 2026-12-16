import {
  loadAchievementSnapshot,
  unearnedTwitchAchievementGroups,
} from '../../achievements';
import {
  compileTwitchTitlePreferRegex,
  getArtifactSettings,
} from '../settings';
import { findActivityCard } from '../siteState/shared';
import {
  compareTwitchPreferenceRanks,
  twitchHeadingGroup,
  twitchStreamPreferenceRank,
  type TwitchPreferenceContext,
  type TwitchStreamGroup,
} from '../ui/twitchPick';
import { ensureOptimizerStyles } from '../ui/styles';
import { getValidAccessToken } from './auth';
import {
  bindTwitchAuthControls,
  renderTwitchAuthControlsHtml,
} from './connectUi';
import { getFollowedTwitchLogins } from './follows';
import {
  fetchTwitchStreamTitles,
  type TwitchStreamHelixInfo,
} from './streams';

const TITLE_ATTR = 'data-ao-twitch-title';
const GAME_ATTR = 'data-ao-twitch-game';
const FOLLOWING_ATTR = 'data-ao-twitch-following';
const AUTH_HOST_ID = 'ao-twitch-page-auth';
const TWITCH_HOST = /(^|\.)twitch\.tv$/i;
/**
While rows are still missing Helix title/game, re-enrich on this interval.
Needed because a static list won't fire MutationObserver after a Helix miss.
*/
const MISSING_HELIX_RETRY_MS = 3000;

/**
Suppress MutationObserver while we reorder rows (reordering is a DOM mutation).
*/
const domWriteGate: { quiet: boolean } = { quiet: false };

function normalizedPath(): string {
  let path = location.pathname;
  while (path.endsWith('/') && path.length > 1) {
    path = path.slice(0, -1);
  }
  return path;
}

/**
/quests Watch Twitch card, /twitch/live list, or Control Center Watch Twitch.
*/
export function isTwitchStreamsSurface(): boolean {
  const path = normalizedPath();
  if (path.endsWith('/twitch/live')) {
    return true;
  }
  if (path.includes('/control-center') && !path.includes('/battle-pass')) {
    return true;
  }
  return path.endsWith('/quests') && !path.includes('/steam/quests');
}

function loginFromHref(href: string): string | undefined {
  try {
    const url = new URL(href, location.origin);
    if (!TWITCH_HOST.test(url.hostname)) {
      return undefined;
    }
    const login = url.pathname.replace(/^\//, '').split('/', 1)[0];
    return login ? login.toLowerCase() : undefined;
  } catch {
    return undefined;
  }
}

function findWatchTwitchCard(): Element | undefined {
  return findActivityCard(document, /^Watch Twitch$/i);
}

function findLivePageRoot(): Element | undefined {
  const heading = [...document.querySelectorAll('h1')].find((element) =>
    /available streams/i.test(element.textContent),
  );
  return heading?.closest('main') ?? heading?.parentElement ?? undefined;
}

function collectLoginsFromQuestCard(card: Element): string[] {
  const body = card.querySelector('.user-profile__card-body') ?? card;
  const logins: string[] = [];
  const seen = new Set<string>();
  for (const row of body.querySelectorAll('.card-table-row')) {
    const href =
      row.querySelector('a[href*="twitch.tv"]')?.getAttribute('href') ?? '';
    const login = loginFromHref(href);
    if (!login || seen.has(login)) {
      continue;
    }
    seen.add(login);
    logins.push(login);
  }
  return logins;
}

function collectLoginsFromLivePage(root: Element): string[] {
  const logins: string[] = [];
  const seen = new Set<string>();
  for (const media of root.querySelectorAll('.media')) {
    const href =
      media.querySelector('a[href*="twitch.tv"]')?.getAttribute('href') ?? '';
    const login = loginFromHref(href);
    if (!login || seen.has(login)) {
      continue;
    }
    seen.add(login);
    logins.push(login);
  }
  return logins;
}

function doesMarkedSlotNeedFill(
  slot: Element | undefined,
  attribute: string,
): boolean {
  if (!slot?.hasAttribute(attribute)) {
    return true;
  }
  const marked = slot.getAttribute(attribute) ?? '';
  return slot.textContent.trim() !== marked;
}

function titleSlotCandidate(parent: Element): Element | undefined {
  return (
    parent.querySelector(`[${CSS.escape(TITLE_ATTR)}]`) ??
    [...parent.querySelectorAll('.small')].find(
      (element) => !element.hasAttribute(GAME_ATTR),
    ) ??
    undefined
  );
}

function doesHelixInfoNeedFill(parent: Element | undefined): boolean {
  if (!parent) {
    return true;
  }
  return (
    doesMarkedSlotNeedFill(titleSlotCandidate(parent), TITLE_ATTR) ||
    doesMarkedSlotNeedFill(
      parent.querySelector(`[${CSS.escape(GAME_ATTR)}]`) ?? undefined,
      GAME_ATTR,
    )
  );
}

function ensureTitleSlot(parent: Element): Element {
  const marked = parent.querySelector(`[${CSS.escape(TITLE_ATTR)}]`);
  if (marked) {
    return marked;
  }
  const small = [...parent.querySelectorAll('.small')].find(
    (element) => !element.hasAttribute(GAME_ATTR),
  );
  if (small) {
    return small;
  }
  const slot = document.createElement('div');
  slot.className = 'small';
  parent.append(slot);
  return slot;
}

function ensureGameSlot(parent: Element): Element {
  const marked = parent.querySelector(`[${CSS.escape(GAME_ATTR)}]`);
  if (marked) {
    return marked;
  }
  const slot = document.createElement('div');
  slot.className = 'small';
  slot.style.opacity = '0.85';
  const titleSlot = parent.querySelector(`[${CSS.escape(TITLE_ATTR)}]`);
  if (titleSlot) {
    titleSlot.before(slot);
  } else {
    const firstSmall = parent.querySelector('.small');
    if (firstSmall) {
      firstSmall.before(slot);
    } else {
      parent.append(slot);
    }
  }
  return slot;
}

function applyTitle(parent: Element, title: string): void {
  if (!title) {
    return;
  }
  const slot = ensureTitleSlot(parent);
  if (slot.getAttribute(TITLE_ATTR) === title && slot.textContent === title) {
    return;
  }
  slot.textContent = title;
  slot.setAttribute(TITLE_ATTR, title);
}

function applyGame(parent: Element, game: string): void {
  if (!game) {
    // Helix answered with no category — mark tried so we don't spin forever.
    const slot = ensureGameSlot(parent);
    slot.textContent = '';
    slot.setAttribute(GAME_ATTR, '');
    slot.setAttribute('hidden', '');
    return;
  }
  const slot = ensureGameSlot(parent);
  slot.removeAttribute('hidden');
  if (slot.getAttribute(GAME_ATTR) === game && slot.textContent === game) {
    return;
  }
  slot.textContent = game;
  slot.setAttribute(GAME_ATTR, game);
}

function applyHelixInfo(parent: Element, info: TwitchStreamHelixInfo): void {
  applyGame(parent, info.game);
  applyTitle(parent, info.title);
}

function applyFollowingBadge(
  nameHost: Element,
  isFollowing: boolean,
): void {
  const existing = nameHost.querySelector(`[${CSS.escape(FOLLOWING_ATTR)}]`);
  if (!isFollowing) {
    existing?.remove();
    return;
  }
  if (existing) {
    return;
  }
  const badge = document.createElement('span');
  badge.setAttribute(FOLLOWING_ATTR, '1');
  badge.textContent = 'Following';
  badge.style.cssText =
    'display:inline-block;margin-left:8px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:600;line-height:1.4;vertical-align:middle;background:rgba(0,188,140,0.2);color:#00bc8c;border:1px solid rgba(0,188,140,0.45);';
  nameHost.append(badge);
}

function questRowNameHost(row: Element): Element | undefined {
  const details = row.querySelector('.quest-list__quest-details');
  if (!details) {
    return undefined;
  }
  return (
    [...details.children].find(
      (child) => !child.classList.contains('small'),
    ) ?? details
  );
}

function liveMediaNameHost(media: Element): Element | undefined {
  return media.querySelector('.media-body')?.querySelector('h5') ?? undefined;
}

function collectQuestLoginsNeedingTitles(card: Element): string[] {
  const body = card.querySelector('.user-profile__card-body') ?? card;
  const logins: string[] = [];
  const seen = new Set<string>();
  for (const row of body.querySelectorAll('.card-table-row')) {
    const href =
      row.querySelector('a[href*="twitch.tv"]')?.getAttribute('href') ?? '';
    const login = loginFromHref(href);
    if (!login || seen.has(login)) {
      continue;
    }
    const details =
      row.querySelector('.quest-list__quest-details') ?? undefined;
    if (!doesHelixInfoNeedFill(details)) {
      continue;
    }
    seen.add(login);
    logins.push(login);
  }
  return logins;
}

function rowHelixTitle(row: Element): string {
  const marked = row.querySelector(`[${CSS.escape(TITLE_ATTR)}]`);
  if (marked) {
    return marked.textContent.replaceAll(/\s+/g, ' ').trim();
  }
  const details = row.querySelector('.quest-list__quest-details');
  if (!details) {
    return '';
  }
  for (const small of details.querySelectorAll(':scope > .small')) {
    if (small.hasAttribute(GAME_ATTR)) {
      continue;
    }
    return small.textContent.replaceAll(/\s+/g, ' ').trim();
  }
  return '';
}

function rowDisplayName(row: Element, login: string): string {
  const details = row.querySelector('.quest-list__quest-details');
  const nameText =
    [...(details?.children ?? [])].find(
      (child) => !child.classList.contains('small'),
    )?.textContent ??
    row.querySelector('img')?.getAttribute('alt') ??
    login;
  return nameText.replaceAll(/\s+/g, ' ').trim() || login;
}

function didSortRowsByPreference(
  rows: Element[],
  group: TwitchStreamGroup,
  context: TwitchPreferenceContext,
): boolean {
  if (rows.length < 2) {
    return false;
  }
  const ranked = rows.map((row, index) => {
    const href =
      row.querySelector('a[href*="twitch.tv"]')?.getAttribute('href') ?? '';
    const login = loginFromHref(href) ?? `unknown-${String(index)}`;
    const rank = twitchStreamPreferenceRank(
      {
        login,
        displayName: rowDisplayName(row, login),
        title: rowHelixTitle(row),
        group,
      },
      context,
    );
    return { row, index, tier: rank.tier, order: rank.order };
  });
  ranked.sort(compareTwitchPreferenceRanks);
  let isChanged = false;
  for (const [index, item] of ranked.entries()) {
    if (item.row !== rows[index]) {
      isChanged = true;
      break;
    }
  }
  if (!isChanged) {
    return false;
  }
  const anchor = rows[0]?.previousElementSibling ?? undefined;
  let reference: Element | undefined = anchor;
  for (const item of ranked) {
    if (reference) {
      reference.after(item.row);
    } else {
      item.row.parentElement?.append(item.row);
    }
    reference = item.row;
  }
  return true;
}

/**
Reorder stream rows within each heading section by Open-stream preferences.
Section order (special event → Arena → Hive → Partners, etc.) is preserved.
*/
function sortHeadingRowSections(
  root: ParentNode,
  context: TwitchPreferenceContext,
): void {
  const nodes = [
    ...root.querySelectorAll('.card-table-heading, .card-table-row'),
  ];
  let sectionRows: Element[] = [];
  let sectionGroup: TwitchStreamGroup = 'partner';

  const flush = (): void => {
    if (sectionRows.length === 0) {
      return;
    }
    didSortRowsByPreference(sectionRows, sectionGroup, context);
    sectionRows = [];
  };

  for (const node of nodes) {
    if (node.classList.contains('card-table-heading')) {
      flush();
      // Unknown headings (special events) are their own section; don't inherit
      // the previous section's 2× group for ranking.
      sectionGroup = twitchHeadingGroup(node.textContent) ?? 'partner';
      continue;
    }
    sectionRows.push(node);
  }
  flush();
}

function sortQuestCardByPreference(
  card: Element,
  context: TwitchPreferenceContext,
): void {
  const body = card.querySelector('.user-profile__card-body') ?? card;
  sortHeadingRowSections(body, context);
}

async function preferenceContextForSort(
  followed: ReadonlySet<string>,
): Promise<TwitchPreferenceContext> {
  const [settings, achievementSnapshot] = await Promise.all([
    getArtifactSettings(),
    loadAchievementSnapshot(),
  ]);
  const titlePreferRegex = compileTwitchTitlePreferRegex(
    settings.twitchTitlePreferPattern,
  );
  return {
    preferredLogins: settings.preferredTwitchStreamers,
    blockedLogins: settings.blockedTwitchStreamers,
    followedLogins: followed,
    ruleOrder: settings.twitchPickRuleOrder,
    unearnedAchievementGroups:
      unearnedTwitchAchievementGroups(achievementSnapshot),
    ...(titlePreferRegex && { titlePreferRegex }),
  };
}

async function enrichQuestCard(
  card: Element,
  followed: ReadonlySet<string>,
): Promise<void> {
  const body = card.querySelector('.user-profile__card-body') ?? card;
  const allLogins = collectLoginsFromQuestCard(card);
  if (allLogins.length === 0) {
    return;
  }

  const needingTitles = collectQuestLoginsNeedingTitles(card);
  const titles =
    needingTitles.length > 0 && (await getValidAccessToken())
      ? await fetchTwitchStreamTitles(needingTitles)
      : new Map<string, TwitchStreamHelixInfo>();

  for (const row of body.querySelectorAll('.card-table-row')) {
    const href =
      row.querySelector('a[href*="twitch.tv"]')?.getAttribute('href') ?? '';
    const login = loginFromHref(href);
    if (!login) {
      continue;
    }
    const details = row.querySelector('.quest-list__quest-details');
    const info = titles.get(login);
    if (info && details) {
      applyHelixInfo(details, info);
    }
    const nameHost = questRowNameHost(row);
    if (nameHost) {
      applyFollowingBadge(nameHost, followed.has(login));
    }
  }

  domWriteGate.quiet = true;
  try {
    sortQuestCardByPreference(card, await preferenceContextForSort(followed));
  } finally {
    domWriteGate.quiet = false;
  }
}

function collectLiveLoginsNeedingTitles(root: Element): string[] {
  const logins: string[] = [];
  const seen = new Set<string>();
  for (const media of root.querySelectorAll('.media')) {
    const href =
      media.querySelector('a[href*="twitch.tv"]')?.getAttribute('href') ?? '';
    const login = loginFromHref(href);
    if (!login || seen.has(login)) {
      continue;
    }
    const body = media.querySelector('.media-body') ?? undefined;
    if (!doesHelixInfoNeedFill(body)) {
      continue;
    }
    seen.add(login);
    logins.push(login);
  }
  return logins;
}

function sortLivePageByPreference(
  root: Element,
  context: TwitchPreferenceContext,
): void {
  // Live page often reuses the same heading/row table as Quests.
  if (root.querySelector('.card-table-heading')) {
    sortHeadingRowSections(root, context);
    return;
  }

  // Flat media list — sort as one Partners-like bucket (preferred/followed/title).
  const media = [...root.querySelectorAll('.media')].filter((element) =>
    element.querySelector('a[href*="twitch.tv"]'),
  );
  didSortRowsByPreference(media, 'partner', context);
}

async function enrichLivePage(
  root: Element,
  followed: ReadonlySet<string>,
): Promise<void> {
  const allLogins = collectLoginsFromLivePage(root);
  if (allLogins.length === 0) {
    return;
  }

  const needingTitles = collectLiveLoginsNeedingTitles(root);
  const titles =
    needingTitles.length > 0 && (await getValidAccessToken())
      ? await fetchTwitchStreamTitles(needingTitles)
      : new Map<string, TwitchStreamHelixInfo>();

  for (const media of root.querySelectorAll('.media')) {
    const href =
      media.querySelector('a[href*="twitch.tv"]')?.getAttribute('href') ?? '';
    const login = loginFromHref(href);
    if (!login) {
      continue;
    }
    const body = media.querySelector('.media-body');
    const info = titles.get(login);
    if (info && body) {
      applyHelixInfo(body, info);
    }
    const nameHost = liveMediaNameHost(media);
    if (nameHost) {
      applyFollowingBadge(nameHost, followed.has(login));
    }
  }

  domWriteGate.quiet = true;
  try {
    sortLivePageByPreference(root, await preferenceContextForSort(followed));
  } finally {
    domWriteGate.quiet = false;
  }
}

function ensurePageAuthBar(place: (host: HTMLElement) => void): HTMLElement {
  ensureOptimizerStyles();
  let host = document.querySelector<HTMLElement>(`#${AUTH_HOST_ID}`);
  if (host?.isConnected) {
    return host;
  }
  host?.remove();
  host = document.createElement('div');
  host.id = AUTH_HOST_ID;
  host.innerHTML = renderTwitchAuthControlsHtml({ compact: true });
  place(host);
  bindTwitchAuthControls(host, {
    onConnected: () => {
      void refreshPageEnhancements();
    },
    titleLogins: () => collectPageTwitchLogins(),
    onRefreshed: () => {
      void refreshPageEnhancements();
    },
  });
  return host;
}

/**
Live participating logins on the current Twitch streams surface (if any).
*/
export function collectPageTwitchLogins(): string[] {
  const card = findWatchTwitchCard();
  if (card) {
    return collectLoginsFromQuestCard(card);
  }
  const liveRoot = findLivePageRoot();
  return liveRoot ? collectLoginsFromLivePage(liveRoot) : [];
}

function injectAuthBar(): void {
  const liveRoot = findLivePageRoot();
  if (liveRoot) {
    const heading = liveRoot.querySelector('h1');
    if (heading) {
      // Own row under the page title — never share the title line.
      ensurePageAuthBar((host) => {
        heading.after(host);
      });
    }
    return;
  }
  const card = findWatchTwitchCard();
  if (!card) {
    return;
  }
  const body = card.querySelector('.user-profile__card-body');
  if (body) {
    // Top of stream list — leave Complete / Max Cap header alone.
    ensurePageAuthBar((host) => {
      body.prepend(host);
    });
  }
}

const missingInfoRetry: {
  timer: ReturnType<typeof setTimeout> | undefined;
} = {
  timer: undefined,
};

function doesPageStillNeedHelixInfo(): boolean {
  const card = findWatchTwitchCard();
  if (card && collectQuestLoginsNeedingTitles(card).length > 0) {
    return true;
  }
  const liveRoot = findLivePageRoot();
  return Boolean(
    liveRoot && collectLiveLoginsNeedingTitles(liveRoot).length > 0,
  );
}

/**
Keep fetching until missing rows fill. Static lists don't mutate after a Helix
miss, so MutationObserver alone is not enough.
*/
function scheduleMissingHelixInfoRetry(): void {
  if (missingInfoRetry.timer !== undefined) {
    clearTimeout(missingInfoRetry.timer);
    missingInfoRetry.timer = undefined;
  }
  if (!doesPageStillNeedHelixInfo()) {
    return;
  }
  missingInfoRetry.timer = setTimeout(() => {
    missingInfoRetry.timer = undefined;
    void refreshPageEnhancements();
  }, MISSING_HELIX_RETRY_MS);
}

async function refreshPageEnhancements(): Promise<void> {
  if (!isTwitchStreamsSurface()) {
    return;
  }
  injectAuthBar();
  const followed = await getFollowedTwitchLogins();
  const card = findWatchTwitchCard();
  if (card) {
    await enrichQuestCard(card, followed);
  }
  const liveRoot = findLivePageRoot();
  if (liveRoot) {
    await enrichLivePage(liveRoot, followed);
  }
  scheduleMissingHelixInfoRetry();
}

/**
Connect control + Helix titles + Following badges on /quests, /twitch/live,
and Control Center.
*/
export function initTwitchQuestTitleInject(): void {
  if (!isTwitchStreamsSurface()) {
    return;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = (): void => {
    if (domWriteGate.quiet) {
      return;
    }
    if (timer !== undefined) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = undefined;
      void refreshPageEnhancements();
    }, 400);
  };

  void refreshPageEnhancements();
  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

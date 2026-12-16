import { claimBattlePassReward, startBattlePassReward } from '../api';
import { documentBody, firstNonEmpty } from '../../pageGlobals';
import { pageText } from './shared';
import type { SiteState } from './types';

export interface BattlePassReadyClaim {
  milestoneId: string;
  isArp: boolean;
  /**
  Form `action` (`/battle-pass/claim/{instanceId}`). The path id is a
  per-user claim instance, not `milestoneId`.
  */
  claimPath?: string;
  csrfToken?: string;
  body?: Record<string, unknown>;
}

export interface BattlePassStartTarget {
  /**
  Form `action` for Start Battle Pass (scraped — not a guessed URL).
  */
  startPath: string;
  csrfToken?: string;
  body?: Record<string, unknown>;
}

export interface BattlePassState {
  tokens?: number;
  tokensMax?: number;
  /**
  Total milestones with a CLAIM button (ARP, fragments, cosmetics, …).
  */
  readyToClaim: number;
  /**
  Claimable ARP Boost (or flat ARP) milestones — these are multiplied by All-ARP%.
  */
  readyToClaimArp: number;
  /**
  ARP Boost popups still locked on the personal track (not claimable yet).
  */
  lockedArpBoosts?: number;
  /**
  ARP Boost popups already marked claimed / COMPLETE.
  */
  claimedArpBoosts?: number;
  /**
  Ready CLAIM targets scraped from the track (form action + csrf for POSTs).
  */
  readyClaims?: BattlePassReadyClaim[];
  /**
  Personal track not enrolled yet — Start Battle Pass is required before ARP
  progresses the season.
  */
  needsStart?: boolean;
  /**
  Start form target when `needsStart` (POST via account actions).
  */
  startTarget?: BattlePassStartTarget;
  endsInText?: string;
  /**
  Absolute end from the on-page countdown at scrape time (not a 24h slot lock).
  */
  endsAt?: string;
  url: string;
  scrapedAt: string;
}

const BATTLE_PASS_SEASON_RE = /\/battle-pass\/(\d+)/;
/**
Seasons are about one quarter apart. Walk this far past the last known id so
a season that ended (public page redirects to login, like `/battle-pass/1`)
does not hide the next live pass.
*/
const BATTLE_PASS_SEASON_LOOKAHEAD = 6;
const BATTLE_PASS_PATH_CACHE_MS = 15 * 60 * 1000;

const battlePassPathCache: { at: number; path?: string } = { at: 0 };

export function battlePassSeasonId(href: string | undefined): number | undefined {
  if (!href) {
    return undefined;
  }
  const match = BATTLE_PASS_SEASON_RE.exec(href);
  if (!match?.[1]) {
    return undefined;
  }
  const seasonId = Number(match[1]);
  return Number.isSafeInteger(seasonId) && seasonId > 0 ? seasonId : undefined;
}

/**
Personal track. Public `/battle-pass/{id}` is the rewards preview.
*/
export function battlePassControlCenterPath(
  href: string | undefined,
): string | undefined {
  const seasonId = battlePassSeasonId(href);
  return seasonId === undefined
    ? undefined
    : `/control-center/battle-pass/${seasonId}`;
}

function highestBattlePassSeasonId(
  document_: Document,
  selector: string,
): number | undefined {
  let newest: number | undefined;
  for (const node of document_.querySelectorAll(selector)) {
    const seasonId = battlePassSeasonId(node.getAttribute('href') ?? undefined);
    if (seasonId === undefined) {
      continue;
    }
    if (newest === undefined || seasonId > newest) {
      newest = seasonId;
    }
  }
  return newest;
}

/**
Current season from the site's own links.
Logged-in Control Center puts it on the account menu (`a.um-nav-link`).
The homepage widget (`.bp-widget a`) is the same pointer when that tile is
present. Other `/battle-pass/{id}` links are a fallback; the highest id wins.
*/
export function battlePassPathFromDocument(
  document_: Document | undefined,
): string | undefined {
  if (!document_) {
    return undefined;
  }
  const seasonId =
    highestBattlePassSeasonId(
      document_,
      'a.um-nav-link[href*="/battle-pass/"]',
    ) ??
    highestBattlePassSeasonId(
      document_,
      '.bp-widget a[href*="/battle-pass/"]',
    ) ??
    highestBattlePassSeasonId(document_, 'a[href*="/battle-pass/"]');
  return seasonId === undefined
    ? undefined
    : `/control-center/battle-pass/${seasonId}`;
}

/**
Control Center sometimes links the live season the public pages have not
caught up to. Never step backwards onto an ended pass.
*/
export function newerBattlePassPath(
  current: string | undefined,
  document_: Document | undefined,
): string | undefined {
  const linked = battlePassPathFromDocument(document_);
  const linkedId = battlePassSeasonId(linked);
  const currentId = battlePassSeasonId(current);
  if (
    linked &&
    linkedId !== undefined &&
    (currentId === undefined || linkedId > currentId)
  ) {
    return linked;
  }
  return current;
}

export function isPublicBattlePassSeasonPage(options: {
  ok: boolean;
  finalUrl: string;
  html: string;
}): boolean {
  if (!options.ok || isLoginUrl(options.finalUrl)) {
    return false;
  }
  return /class=["'][^"']*\bbp-(?:landing|popup)\b/.test(options.html);
}

function isLoginUrl(finalUrl: string): boolean {
  try {
    const pathname = new URL(finalUrl, 'https://www.alienwarearena.com').pathname;
    return pathname === '/login' || pathname.startsWith('/login/');
  } catch {
    return false;
  }
}

async function isLivePublicBattlePassSeason(seasonId: number): Promise<boolean> {
  const response = await fetch(`/battle-pass/${seasonId}`, {
    headers: { Accept: 'text/html' },
  });
  const html = response.ok ? await response.text() : '';
  return isPublicBattlePassSeasonPage({
    ok: response.ok,
    finalUrl: response.url || `/battle-pass/${seasonId}`,
    html,
  });
}

async function newestLiveSeasonId(
  startId: number,
  isLiveSeason: (seasonId: number) => Promise<boolean>,
): Promise<number | undefined> {
  const lastId = startId + BATTLE_PASS_SEASON_LOOKAHEAD;
  let newest: number | undefined;
  const scan = async (seasonId: number): Promise<number | undefined> => {
    if (seasonId > lastId) {
      return newest;
    }
    try {
      const isLive = await isLiveSeason(seasonId);
      if (isLive) {
        newest = seasonId;
      } else if (newest !== undefined) {
        return newest;
      }
    } catch {
      return newest;
    }
    return scan(seasonId + 1);
  };
  return scan(startId);
}

/**
Control-center path of the newest live season. Ended passes (public URL
redirects to login) are skipped. A known url is only the floor we search
from; a newer `/battle-pass/{id}` replaces it.
*/
export async function discoverBattlePassPath(
  options: {
    knownUrl?: string | undefined;
    hintDocument?: Document;
    force?: boolean;
    isLiveSeason?: (seasonId: number) => Promise<boolean>;
  } = {},
): Promise<string | undefined> {
  const shouldRememberPath = options.isLiveSeason === undefined;
  if (
    shouldRememberPath &&
    options.force !== true &&
    battlePassPathCache.path &&
    Date.now() - battlePassPathCache.at < BATTLE_PASS_PATH_CACHE_MS
  ) {
    return battlePassPathCache.path;
  }

  const hintedIds = [
    battlePassSeasonId(options.knownUrl),
    battlePassSeasonId(battlePassPathFromDocument(options.hintDocument)),
    battlePassSeasonId(battlePassPathFromDocument(document)),
    battlePassSeasonId(location.pathname),
  ].filter((seasonId): seasonId is number => seasonId !== undefined);
  const startId = hintedIds.length > 0 ? Math.max(...hintedIds) : 1;
  const newest = await newestLiveSeasonId(
    startId,
    options.isLiveSeason ?? isLivePublicBattlePassSeason,
  );
  const path =
    newest === undefined
      ? battlePassControlCenterPath(options.knownUrl)
      : `/control-center/battle-pass/${newest}`;
  if (shouldRememberPath && path) {
    battlePassPathCache.at = Date.now();
    battlePassPathCache.path = path;
  }
  return path;
}

function isStaticBattlePassPreview(document_: Document): boolean {
  return Boolean(
    document_.querySelector('.bp-landing--static, .bp-landing__login-prompt') &&
      !document_.querySelector(
        '.bp-popup__claim-btn, .bp-popup__claimed, form[data-claim-form]',
      ),
  );
}

/**
Popup shells can paint before CLAIM / COMPLETE markers. Without those (or
legacy "Ready to claim" copy) the track is still loading — do not cache 0.
*/
function hasBattlePassClaimUi(document_: Document): boolean {
  return Boolean(
    document_.querySelector('.bp-popup__claim-btn, .bp-popup__claimed') ??
      /Ready to claim/i.test(documentBody(document_)?.textContent ?? ''),
  );
}

/**
AWA: "To begin the Battle Pass, you must select Start Battle Pass."
Header button on the personal track; homepage / CC widget uses a start form.
*/
export function hasBattlePassStartUi(document_: Document): boolean {
  return Boolean(
    document_.querySelector(
      '.bp-header__start-btn, .bp-widget__start-form, .bp-widget__recap--start',
    ),
  );
}

function isFormElement(
  node: Element | undefined,
): node is HTMLFormElement {
  if (!node) {
    return false;
  }
  const tag =
    'tag' in node && typeof (node as { tag?: unknown }).tag === 'string'
      ? (node as { tag: string }).tag
      : node.tagName;
  return tag.toLowerCase() === 'form';
}

function battlePassStartForm(document_: Document): HTMLFormElement | undefined {
  const fromWidget =
    document_.querySelector('.bp-widget__start-form') ?? undefined;
  if (isFormElement(fromWidget)) {
    return fromWidget;
  }
  const button = document_.querySelector('.bp-header__start-btn');
  const fromButton = button?.closest('form') ?? undefined;
  return isFormElement(fromButton) ? fromButton : undefined;
}

export function scrapeBattlePassStartTarget(
  document_: Document,
): BattlePassStartTarget | undefined {
  const form = battlePassStartForm(document_);
  if (!form) {
    return undefined;
  }
  const trimmedPath = form.getAttribute('action')?.trim();
  if (!trimmedPath) {
    return undefined;
  }
  const csrfToken = form
    .querySelector<HTMLInputElement>('input[name="_csrf_token"]')
    ?.value;
  const target: BattlePassStartTarget = { startPath: trimmedPath };
  if (csrfToken) {
    target.csrfToken = csrfToken;
  }
  const body: Record<string, unknown> = {};
  for (const input of form.querySelectorAll('input[name]')) {
    const name =
      input.getAttribute('name')?.trim() ??
      ('name' in input && typeof input.name === 'string' ? input.name.trim() : '');
    if (!name || name === '_csrf_token') {
      continue;
    }
    const value =
      'value' in input && (typeof input.value === 'string' || typeof input.value === 'number')
        ? String(input.value)
        : '';
    body[name] = value;
  }
  if (Object.keys(body).length > 0) {
    target.body = body;
  }
  return target;
}

function resolveBattlePassUrl(
  document_: Document,
  pageUrl?: string,
): string | undefined {
  return (
    battlePassControlCenterPath(pageUrl) ??
    battlePassPathFromDocument(document_) ??
    battlePassControlCenterPath(location.pathname)
  );
}

function scrapeBattlePassTokens(
  state: BattlePassState,
  document_: Document,
  body: string,
): void {
  const tokensMatch = /BATTLE TOKENS\s*([\d,]+)\s*\/\s*([\d,]+)/i.exec(body);
  if (tokensMatch?.[1] && tokensMatch[2]) {
    state.tokens = Number(tokensMatch[1].replaceAll(',', ''));
    state.tokensMax = Number(tokensMatch[2].replaceAll(',', ''));
  }
  const tokenCount = numberFromElement(document_, '.bp-header__token-count');
  const tokenTotal = numberFromElement(document_, '.bp-header__token-total');
  if (tokenCount !== undefined) {
    state.tokens = tokenCount;
  }
  if (tokenTotal !== undefined) {
    state.tokensMax = tokenTotal;
  }
}

export function scrapeBattlePassFromDocument(
  document_: Document,
  pageUrl?: string,
): BattlePassState | undefined {
  // `/battle-pass/{id}` is a logged-out rewards map (every milestone locked).
  // Caching that as 0 ready would wipe the personal track.
  if (isStaticBattlePassPreview(document_)) {
    return undefined;
  }

  const url = resolveBattlePassUrl(document_, pageUrl);
  if (!url) {
    return undefined;
  }

  // Not enrolled yet — persist so CC can todo / auto-start. No claim UI yet.
  if (hasBattlePassStartUi(document_)) {
    const state: BattlePassState = {
      readyToClaim: 0,
      readyToClaimArp: 0,
      needsStart: true,
      url,
      scrapedAt: new Date().toISOString(),
    };
    const startTarget = scrapeBattlePassStartTarget(document_);
    if (startTarget) {
      state.startTarget = startTarget;
    }
    scrapeBattlePassTokens(state, document_, pageText(document_));
    applyBattlePassEnd(state, document_);
    return state;
  }

  const body = pageText(document_);
  const popups = document_.querySelectorAll('.bp-popup[data-milestone-id]');
  const legacyClaims = (body.match(/Ready to claim/gi) ?? []).length;
  // Tokens can be in the fetch HTML while claim popups are client-rendered.
  // Treat that as "not loaded" so we don't cache 0 ready over real boosts.
  if (legacyClaims === 0 && popups.length === 0) {
    return undefined;
  }
  // Popup shells alone are not a loaded track — same premature-0 risk as a
  // remote empty shell.
  if (!hasBattlePassClaimUi(document_)) {
    return undefined;
  }

  const readyClaims = listReadyClaimsFromDocument(document_);
  const { readyToClaim, readyToClaimArp } = countBattlePassClaims(document_);
  const arpTrack = countBattlePassArpTrack(document_);

  const state: BattlePassState = {
    readyToClaim,
    readyToClaimArp,
    lockedArpBoosts: arpTrack.lockedArp,
    claimedArpBoosts: arpTrack.claimedArp,
    url,
    scrapedAt: new Date().toISOString(),
  };
  if (readyClaims.length > 0) {
    state.readyClaims = readyClaims;
  }

  scrapeBattlePassTokens(state, document_, body);
  applyBattlePassEnd(state, document_);

  return state;
}

const BATTLE_PASS_ENDS_RE =
  /battle\s*pass\s*ends?\s*in\s*(\d{1,3}(?:\s*:\s*\d{1,2}){2,3})/i;

function numberFromElement(
  document_: Document,
  selector: string,
): number | undefined {
  const raw = document_.querySelector(selector)?.textContent.replaceAll(',', '').trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return undefined;
  }
  return Number(raw);
}

function battlePassEndsAtFromDocument(document_: Document): string | undefined {
  const raw = document_.querySelector<HTMLElement>(
      '.bp-header__countdown[data-countdown], .bp-widget__countdown[data-countdown]',
    )?.dataset.countdown?.trim();
  if (!raw) {
    return undefined;
  }
  const endsAt = Date.parse(raw);
  return Number.isNaN(endsAt) ? undefined : new Date(endsAt).toISOString();
}

function applyBattlePassEnd(state: BattlePassState, document_: Document): void {
  const absolute = battlePassEndsAtFromDocument(document_);
  if (absolute) {
    state.endsAt = absolute;
  }
  applyBattlePassCountdown(state, pageText(document_));
}

function applyBattlePassCountdown(state: BattlePassState, body: string): void {
  const endsMatch = BATTLE_PASS_ENDS_RE.exec(body);
  if (!endsMatch?.[1]) {
    return;
  }
  const raw = endsMatch[1].replaceAll(/\s+/g, ' ').trim();
  state.endsInText = raw;
  const remaining = parseBattlePassCountdownMs(raw);
  // `data-countdown` is an absolute timestamp. The visible clock is only a fallback.
  if (remaining !== undefined && !state.endsAt) {
    state.endsAt = new Date(Date.now() + remaining).toISOString();
  }
}

/**
`13 : 12 : 35 : 05` (d:h:m:s) or `12:35:05` (h:m:s).
*/
export function parseBattlePassCountdownMs(text: string): number | undefined {
  const parts = text
    .trim()
    .split(':')
    .map((part) => Number(part.trim()))
    .filter((part) => Number.isFinite(part));
  if (parts.length < 3 || parts.length > 4) {
    return undefined;
  }
  const seconds = parts.at(-1) ?? 0;
  const minutes = parts.at(-2) ?? 0;
  const hours = parts.at(-3) ?? 0;
  const days = parts.length === 4 ? (parts[0] ?? 0) : 0;
  return (((days * 24 + hours) * 60 + minutes) * 60 + seconds) * 1000;
}

export function battlePassRemainingMs(
  battlePass: BattlePassState | undefined,
  now = Date.now(),
): number | undefined {
  if (!battlePass) {
    return undefined;
  }
  if (battlePass.endsAt) {
    const endsAt = Date.parse(battlePass.endsAt);
    if (!Number.isNaN(endsAt)) {
      return Math.max(0, endsAt - now);
    }
  }
  if (!battlePass.endsInText || !battlePass.scrapedAt) {
    return undefined;
  }
  const parsed = parseBattlePassCountdownMs(battlePass.endsInText);
  const scrapedAt = Date.parse(battlePass.scrapedAt);
  return parsed === undefined || Number.isNaN(scrapedAt) ? undefined : Math.max(0, parsed - (now - scrapedAt));
}

/**
Remote zeros are trusted: callers settle CLAIM buttons via iframe before merge
(CLAIM is JS-rendered; see requiresIframeFallback). Do not keep stale
readyToClaim after a settled 0.
*/
export function mergeBattlePassScrape(
  scraped: BattlePassState,
  previous: BattlePassState | undefined,
): BattlePassState {
  const scrapedId = battlePassSeasonId(scraped.url);
  const previousId = battlePassSeasonId(previous?.url);
  // Visiting an ended pass must not replace the current season's ready claims.
  if (
    previous &&
    scrapedId !== undefined &&
    previousId !== undefined &&
    scrapedId < previousId
  ) {
    return previous;
  }
  if (scraped.endsAt || !previous?.endsAt) {
    return scraped;
  }
  const merged: BattlePassState = {
    ...scraped,
    endsAt: previous.endsAt,
  };
  if (!merged.endsInText && previous.endsInText) {
    merged.endsInText = previous.endsInText;
  }
  return merged;
}

const LIVE_SCRAPE_CLAIM_RESURRECT_MS = 5000;

/**
Apply a sessionStorage live scrape from claim → navigate-away.

Unload often stashes a pre-claim DOM (CLAIM still visible) after GM already
persisted 0. Never let that resurrect readyToClaim over a same-season
persist within a few seconds.
*/
export function mergeBattlePassLiveScrape(
  live: BattlePassState,
  previous: BattlePassState | undefined,
): BattlePassState {
  if (!previous) {
    return live;
  }
  const liveAt = Date.parse(live.scrapedAt);
  const previousAt = Date.parse(previous.scrapedAt);
  if (
    !Number.isNaN(liveAt) &&
    !Number.isNaN(previousAt) &&
    liveAt < previousAt
  ) {
    return previous;
  }
  const liveId = battlePassSeasonId(live.url);
  const previousId = battlePassSeasonId(previous.url);
  const isSameSeason =
    liveId !== undefined && previousId !== undefined && liveId === previousId;
  if (
    isSameSeason &&
    live.readyToClaim > previous.readyToClaim &&
    !Number.isNaN(liveAt) &&
    !Number.isNaN(previousAt) &&
    liveAt - previousAt < LIVE_SCRAPE_CLAIM_RESURRECT_MS
  ) {
    return previous;
  }
  return mergeBattlePassScrape(live, previous);
}

export function applyBattlePassEndFromDocument(
  next: SiteState,
  document_: Document,
): void {
  if (!next.battlePass) {
    return;
  }
  const battlePass = { ...next.battlePass };
  applyBattlePassEnd(battlePass, document_);
  next.battlePass = battlePass;
}

/**
Control Center / homepage widget can show Start before the personal track is
opened — stamp `needsStart` so the action plan surfaces it.
*/
export function applyBattlePassStartHintFromDocument(
  next: SiteState,
  document_: Document,
): void {
  if (!hasBattlePassStartUi(document_)) {
    return;
  }
  const scraped = scrapeBattlePassFromDocument(
    document_,
    next.battlePass?.url ?? location.pathname,
  );
  if (!scraped?.needsStart) {
    return;
  }
  next.battlePass = mergeBattlePassScrape(scraped, next.battlePass);
}

/**
Battle Pass track popups use `.bp-popup__claim-btn` (often hidden until opened).
Free and premium tracks share one form action — count unique claim POSTs.
*/
function popupMilestoneId(popup: Element): string {
  return (popup as HTMLElement).dataset.milestoneId ?? '';
}

function listReadyClaimsFromDocument(
  document_: Document,
): BattlePassReadyClaim[] {
  const claims: BattlePassReadyClaim[] = [];
  const popups = document_.querySelectorAll('.bp-popup[data-milestone-id]');
  for (const popup of popups) {
    const milestoneId = popupMilestoneId(popup);
    if (!milestoneId) {
      continue;
    }
    claims.push(...readyClaimsFromPopup(popup as HTMLElement));
  }
  return uniqueReadyClaims(claims);
}

function readyClaimFromButton(
  button: HTMLElement,
  popup: HTMLElement,
): BattlePassReadyClaim {
  const form = button.closest('form');
  const trimmedPath = form?.getAttribute('action')?.trim();
  const claimPath = trimmedPath === '' ? undefined : trimmedPath;
  const csrfToken = form
    ?.querySelector<HTMLInputElement>('input[name="_csrf_token"]')
    ?.value;
  const milestoneId =
    (form instanceof HTMLElement ? form.dataset.milestoneId : undefined) ??
    popupMilestoneId(popup);
  const claim: BattlePassReadyClaim = {
    milestoneId,
    isArp: isArpClaimPopup(popup),
  };
  if (claimPath) {
    claim.claimPath = claimPath;
  }
  if (csrfToken) {
    claim.csrfToken = csrfToken;
  }
  if (!claimPath) {
    claim.body = {
      ...datasetRecord(popup),
      ...datasetRecord(button),
    };
  }
  return claim;
}

function readyClaimsFromPopup(popup: HTMLElement): BattlePassReadyClaim[] {
  return [...popup.querySelectorAll('.bp-popup__claim-btn')].map((button) =>
    readyClaimFromButton(button as HTMLElement, popup),
  );
}

function countBattlePassClaims(document_: Document): {
  readyToClaim: number;
  readyToClaimArp: number;
} {
  const readyClaims = listReadyClaimsFromDocument(document_);
  if (readyClaims.length > 0) {
    return {
      readyToClaim: readyClaims.length,
      readyToClaimArp: readyClaims.filter((claim) => claim.isArp).length,
    };
  }

  // Popup track is loaded: CLAIM buttons are the source of truth. Do not fall
  // back to body "Ready to claim" copy — that text often lingers after claim
  // and resurrected stale todos after back-navigation.
  if (document_.querySelectorAll('.bp-popup[data-milestone-id]').length > 0) {
    return { readyToClaim: 0, readyToClaimArp: 0 };
  }

  // Legacy / alternate copy when the popup track is not in the DOM.
  const legacy = (pageText(document_).match(/Ready to claim/gi) ?? []).length;
  return { readyToClaim: legacy, readyToClaimArp: legacy };
}

/**
ARP Boost popups on the personal track: ready (CLAIM), claimed (COMPLETE),
or still locked. Popup-level — one milestone per card.
*/
function countBattlePassArpTrack(document_: Document): {
  readyArp: number;
  claimedArp: number;
  lockedArp: number;
} {
  let readyArp = 0;
  let claimedArp = 0;
  let lockedArp = 0;
  for (const node of document_.querySelectorAll(
    '.bp-popup[data-milestone-id]',
  )) {
    const popup = node as HTMLElement;
    if (!isArpClaimPopup(popup)) {
      continue;
    }
    if (popup.querySelector('.bp-popup__claim-btn')) {
      readyArp += 1;
    } else if (popup.querySelector('.bp-popup__claimed')) {
      claimedArp += 1;
    } else {
      lockedArp += 1;
    }
  }
  return { readyArp, claimedArp, lockedArp };
}

function isBattlePassArpRewardTitle(title: string): boolean {
  const trimmed = title.trim();
  // "ARP Boost", "50 ARP Mega Boost" (word between ARP and Boost).
  if (/ARP\s*(?:Mega\s*)?Boost/i.test(trimmed)) {
    return true;
  }
  // "25 ARP" / "50 ARP …" — not "25 ARP Required" (requirement line).
  return (
    /^\d[\d,]*\s*ARP(?:\s|$)/i.test(trimmed) && !/\bRequired\b/i.test(trimmed)
  );
}

function battlePassPopupTitle(popup: HTMLElement): string {
  return popup.querySelector('.bp-popup__title')?.textContent.trim() ?? '';
}

function isArpClaimPopup(popup: HTMLElement): boolean {
  return isBattlePassArpRewardTitle(battlePassPopupTitle(popup));
}

function claimIdentity(claim: BattlePassReadyClaim): string {
  return claim.claimPath ?? claim.milestoneId;
}

function uniqueReadyClaims(
  claims: BattlePassReadyClaim[],
): BattlePassReadyClaim[] {
  const seen = new Set<string>();
  const unique: BattlePassReadyClaim[] = [];
  for (const claim of claims) {
    const key = claimIdentity(claim);
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(claim);
  }
  return unique;
}

function claimButtonIdentity(button: HTMLElement, popup: HTMLElement): string {
  const form = button.closest('form');
  return firstNonEmpty(
    form?.getAttribute('action')?.trim() ?? undefined,
    popup.dataset.milestoneId,
  );
}

function pushUniqueClaimButton(
  items: { button: HTMLElement; popup: HTMLElement }[],
  seen: Set<string>,
  button: Element,
  popup: HTMLElement,
): void {
  const key = claimButtonIdentity(button as HTMLElement, popup);
  if (!key || seen.has(key)) {
    return;
  }
  seen.add(key);
  items.push({ button: button as HTMLElement, popup });
}

export function listBattlePassClaimButtons(
  options: {
    document?: Document;
    shouldSkipArpBoosts?: boolean;
  } = {},
): { button: HTMLElement; popup: HTMLElement }[] {
  const document_ = options.document ?? document;
  const shouldSkipArpBoosts = options.shouldSkipArpBoosts === true;
  const popups = document_.querySelectorAll('.bp-popup[data-milestone-id]');
  const items: { button: HTMLElement; popup: HTMLElement }[] = [];
  const seen = new Set<string>();
  for (const popup of popups) {
    const popupElement = popup as HTMLElement;
    if (shouldSkipArpBoosts && isArpClaimPopup(popupElement)) {
      continue;
    }
    for (const button of popupElement.querySelectorAll('.bp-popup__claim-btn')) {
      pushUniqueClaimButton(items, seen, button, popupElement);
    }
  }
  return items;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
Gap between Battle Pass claim POSTs. Claiming several in one burst has
triggered a site-side bug for other users.
*/
const CLAIM_QUEUE_GAP_MS = 1500;

function waitWhile(
  isWaiting: () => boolean,
  timeoutMs: number,
): Promise<void> {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    const poll = (): void => {
      if (!isWaiting() || Date.now() - startedAt >= timeoutMs) {
        resolve();
        return;
      }
      setTimeout(poll, 100);
    };
    poll();
  });
}

interface BattlePassClaimEndpoint {
  path: string;
  hasIdInPath: boolean;
  idParameter: string;
}

const claimEndpointCache: { value?: BattlePassClaimEndpoint } = {};

function jsonishId(value: string): string | number {
  return /^\d+$/.test(value) ? Number(value) : value;
}

function datasetRecord(element: HTMLElement): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(element.dataset)) {
    if (value === undefined || value === '') {
      continue;
    }
    record[key] = jsonishId(value);
  }
  return record;
}

function isBattlePassClaimPath(path: string): boolean {
  const normalized = path.toLowerCase();
  if (
    /giveaway|marketplace|ucf\/show|community-giveaway|vote\//.test(normalized)
  ) {
    return false;
  }
  const hasClaim = normalized.includes('claim');
  const hasBattlePass = /battle-?pass/.test(normalized);
  const hasMilestone = normalized.includes('milestone');
  return hasClaim && (hasBattlePass || hasMilestone);
}

function endpointFromHref(raw: string): BattlePassClaimEndpoint | undefined {
  let path = raw.trim();
  try {
    const url = new URL(path, location.origin);
    if (url.origin !== location.origin) {
      return undefined;
    }
    path = `${url.pathname}${url.search}`;
  } catch {
    return undefined;
  }
  if (!isBattlePassClaimPath(path)) {
    return undefined;
  }
  const hasIdInPath = /\/\d+\/?$/.test(urlPathname(path));
  return {
    path: hasIdInPath ? path.replace(/\/\d+\/?$/, '') : path,
    hasIdInPath,
    idParameter: 'milestoneId',
  };
}

function urlPathname(path: string): string {
  const q = path.indexOf('?');
  return q === -1 ? path : path.slice(0, q);
}

function firstClaimEndpoint(
  candidates: (string | undefined)[],
): BattlePassClaimEndpoint | undefined {
  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    const endpoint = endpointFromHref(candidate);
    if (endpoint) {
      return endpoint;
    }
  }
  return undefined;
}

function endpointFromClaimMarkup(
  document_: Document,
): BattlePassClaimEndpoint | undefined {
  const claimButtons = listBattlePassClaimButtons({ document: document_ });
  for (const item of claimButtons) {
    const endpoint = firstClaimEndpoint([
      item.button.closest('form')?.getAttribute('action') ?? undefined,
      item.button.getAttribute('href') ?? undefined,
      item.button.getAttribute('formaction') ?? undefined,
      item.button.dataset.url,
      item.button.dataset.href,
      item.button.dataset.action,
      item.popup.dataset.url,
      item.popup.dataset.href,
      item.popup.dataset.claimUrl,
    ]);
    if (endpoint) {
      return endpoint;
    }
  }
  return undefined;
}

function idParameterFromSource(source: string): string {
  const match = /(?:milestoneId|milestone_id|rewardId)\s*:/i.exec(source);
  return /rewardId/i.test(match?.[0] ?? '') ? 'rewardId' : 'milestoneId';
}

function endpointFromQuotedPath(
  path: string,
  source: string,
  hasIdInPathHint = false,
): BattlePassClaimEndpoint | undefined {
  if (!isBattlePassClaimPath(path)) {
    return undefined;
  }
  const hasIdInPath =
    hasIdInPathHint ||
    /\/\d+\/?$/.test(urlPathname(path)) ||
    /\$\{|\{id\}|\{milestone/i.test(path);
  return {
    path: hasIdInPath ? path.replace(/\/\d+\/?$/, '').replace(/\/$/, '') : path,
    hasIdInPath,
    idParameter: idParameterFromSource(source),
  };
}

function endpointFromScripts(source: string): BattlePassClaimEndpoint | undefined {
  const concat =
    /['"](\/[^'"]*(?:claim[^'"]*(?:battle|milestone)|(?:battle-pass|milestone)[^'"]*claim)[^'"]*)['"]\s*\+/i.exec(
      source,
    );
  if (concat?.[1]) {
    const fromConcat = endpointFromQuotedPath(concat[1], source, true);
    if (fromConcat) {
      return fromConcat;
    }
  }
  const quotedPath =
    /['"](\/[^'"]*(?:claim[^'"]*(?:battle|milestone)|(?:battle-pass|milestone)[^'"]*claim)[^'"]*)['"]/gi;
  for (const match of source.matchAll(quotedPath)) {
    const endpoint = endpointFromQuotedPath(match[1] ?? '', source);
    if (endpoint) {
      return endpoint;
    }
  }
  const ajaxPath =
    /(?:\.post|\.ajax|fetch)\(\s*['"](\/[^'"]+)['"]/gi;
  for (const match of source.matchAll(ajaxPath)) {
    const endpoint = endpointFromQuotedPath(match[1] ?? '', source);
    if (endpoint) {
      return endpoint;
    }
  }
  return undefined;
}

function collectInlineScriptText(document_: Document): string {
  return [...document_.querySelectorAll('script:not([src])')]
    .map((script) => script.textContent)
    .join('\n');
}

function pageScriptUrls(document_: Document): string[] {
  const urls: string[] = [];
  const add = (raw: string | undefined): void => {
    if (!raw) {
      return;
    }
    try {
      const url = new URL(raw, location.origin);
      if (url.origin !== location.origin) {
        return;
      }
      urls.push(url.href);
    } catch {
      // Ignore malformed script URLs.
    }
  };
  for (const script of document_.querySelectorAll('script[src]')) {
    add(script.getAttribute('src') ?? undefined);
  }
  for (const link of document_.querySelectorAll(
    'link[rel="preload"][as="script"], link[as="script"]',
  )) {
    add(link.getAttribute('href') ?? undefined);
  }
  return [...new Set(urls)]
    .filter(
      (href) =>
        !/jquery|bootstrap|gtag|gtm|recaptcha|cloudflare|analytics|hotjar|sentry/i.test(
          href,
        ),
    )
    .slice(0, 24);
}

interface JQueryEventBag {
  click?: { handler?: (...arguments_: unknown[]) => unknown }[];
}

function endpointFromJquery(
  document_: Document,
): BattlePassClaimEndpoint | undefined {
  const view = (document_.defaultView ?? undefined) as
    | (Window & {
        jQuery?: {
          _data?: (element: EventTarget, key: string) => unknown;
        };
      })
    | undefined;
  const readEvents = view?.jQuery?._data;
  if (typeof readEvents !== 'function') {
    return undefined;
  }
  const roots: EventTarget[] = [
    ...document_.querySelectorAll('.bp-popup__claim-btn'),
    document_,
  ];
  if (documentBody(document_)) {
    roots.push(document_.body);
  }
  for (const root of roots) {
    const events = readEvents(root, 'events') as JQueryEventBag | undefined;
    const handlers = events?.click ?? [];
    const source = handlers
      .map((entry) => String(entry.handler ?? ''))
      .join('\n');
    const found = endpointFromScripts(source);
    if (found) {
      return found;
    }
  }
  return undefined;
}

async function endpointFromPageScripts(
  document_: Document,
): Promise<BattlePassClaimEndpoint | undefined> {
  const hrefs = pageScriptUrls(document_);
  const search = async (
    index: number,
  ): Promise<BattlePassClaimEndpoint | undefined> => {
    const href = hrefs[index];
    if (href === undefined) {
      return undefined;
    }
    try {
      const response = await fetch(href);
      const text = await response.text();
      const handlerAt = text.search(/bp-popup__claim-btn|claim-btn/i);
      const fromFile =
        handlerAt >= 0
          ? (endpointFromScripts(
              text.slice(Math.max(0, handlerAt - 2000), handlerAt + 4000),
            ) ?? endpointFromScripts(text))
          : endpointFromScripts(text);
      if (fromFile) {
        return fromFile;
      }
    } catch {
      // Same-origin script fetch can fail on hashed chunks; keep looking.
    }
    return search(index + 1);
  };
  return search(0);
}

async function fetchBattlePassDocument(
  path?: string,
): Promise<Document | undefined> {
  const resolved =
    path ??
    (await discoverBattlePassPath({
      knownUrl: battlePassControlCenterPath(location.pathname),
    }));
  if (!resolved) {
    return undefined;
  }
  try {
    const response = await fetch(resolved, {
      headers: { Accept: 'text/html' },
    });
    return response.ok ? new DOMParser().parseFromString(await response.text(), 'text/html') : undefined;
  } catch {
    return undefined;
  }
}

function cacheClaimEndpoint(
  endpoint: BattlePassClaimEndpoint,
): BattlePassClaimEndpoint {
  claimEndpointCache.value = endpoint;
  console.info(
    '[AWA Toolkit] Battle Pass claim POST',
    endpoint.path,
    endpoint.hasIdInPath ? '(id in path)' : '',
  );
  return endpoint;
}

async function searchDocumentForClaimEndpoint(
  document_: Document,
): Promise<BattlePassClaimEndpoint | undefined> {
  return (
    endpointFromClaimMarkup(document_) ??
    endpointFromScripts(collectInlineScriptText(document_)) ??
    endpointFromJquery(document_) ??
    (await endpointFromPageScripts(document_))
  );
}

async function discoverBattlePassClaimEndpoint(
  document_?: Document,
): Promise<BattlePassClaimEndpoint | undefined> {
  if (claimEndpointCache.value) {
    return claimEndpointCache.value;
  }
  if (document_) {
    const found = await searchDocumentForClaimEndpoint(document_);
    if (found) {
      return cacheClaimEndpoint(found);
    }
  }
  const isOnBattlePassPage = location.pathname.includes('/battle-pass');
  const hasSearchedFetchedPage = Boolean(document_ && document_ !== document);
  if (!isOnBattlePassPage && !hasSearchedFetchedPage) {
    const fetched = await fetchBattlePassDocument();
    if (fetched) {
      const found = await searchDocumentForClaimEndpoint(fetched);
      if (found) {
        return cacheClaimEndpoint(found);
      }
    }
  }
  return undefined;
}

function resolveClaimPath(
  endpoint: BattlePassClaimEndpoint,
  milestoneId: string,
): string {
  if (!endpoint.hasIdInPath) {
    return endpoint.path;
  }
  const trimmed = endpoint.path.replace(/\/$/, '');
  return trimmed.endsWith(`/${milestoneId}`) ? trimmed : `${trimmed}/${milestoneId}`;
}

function resolveClaimBody(
  endpoint: BattlePassClaimEndpoint | undefined,
  claim: BattlePassReadyClaim,
): Record<string, unknown> {
  if (claim.csrfToken) {
    return { _csrf_token: claim.csrfToken };
  }
  const body: Record<string, unknown> = { ...claim.body };
  if (endpoint && body[endpoint.idParameter] === undefined) {
    body[endpoint.idParameter] = jsonishId(claim.milestoneId);
  }
  return body;
}

function claimKey(claim: BattlePassReadyClaim): string {
  return claimIdentity(claim);
}

function claimPostPath(
  claim: BattlePassReadyClaim,
  endpoint: BattlePassClaimEndpoint | undefined,
): string | undefined {
  if (claim.claimPath) {
    return claim.claimPath;
  }
  return endpoint && claim.milestoneId ? resolveClaimPath(endpoint, claim.milestoneId) : undefined;
}

async function claimReadyViaApi(
  claims: BattlePassReadyClaim[],
  endpoint: BattlePassClaimEndpoint | undefined,
): Promise<{ claimed: number; postedPaths: Set<string> }> {
  const seen = new Set<string>();
  const postedPaths = new Set<string>();
  const queue: { path: string; claim: BattlePassReadyClaim }[] = [];
  for (const claim of uniqueReadyClaims(claims)) {
    const path = claimPostPath(claim, endpoint);
    const key = claimKey(claim);
    if (!path || seen.has(key)) {
      continue;
    }
    seen.add(key);
    queue.push({ path, claim });
  }
  const postAt = async (index: number, claimed: number): Promise<number> => {
    const item = queue[index];
    if (!item) {
      return claimed;
    }
    if (index > 0) {
      await delay(CLAIM_QUEUE_GAP_MS);
    }
    const result = await claimBattlePassReward(
      item.path,
      resolveClaimBody(endpoint, item.claim),
    );
    postedPaths.add(item.path);
    return postAt(index + 1, result.ok ? claimed + 1 : claimed);
  };
  return { claimed: await postAt(0, 0), postedPaths };
}

function claimsFromLiveButtons(
  items: { button: HTMLElement; popup: HTMLElement }[],
): BattlePassReadyClaim[] {
  return uniqueReadyClaims(
    items.map((item) => readyClaimFromButton(item.button, item.popup)),
  );
}

async function clickRemainingClaimButtons(
  document_: Document,
  options: {
    shouldSkipArpBoosts?: boolean;
    skipPaths?: Set<string>;
  } = {},
): Promise<number> {
  const attempted = new WeakSet<HTMLElement>();
  const skipPaths = options.skipPaths ?? new Set<string>();
  const clickNext = async (
    claimed: number,
    hasClicked: boolean,
  ): Promise<number> => {
    if (claimed >= 40) {
      return claimed;
    }
    const next = listBattlePassClaimButtons({
      document: document_,
      ...(options.shouldSkipArpBoosts !== undefined && {
        shouldSkipArpBoosts: options.shouldSkipArpBoosts,
      }),
    }).find((item) => {
      if (!item.button.isConnected || attempted.has(item.button)) {
        return false;
      }
      const path = claimButtonIdentity(item.button, item.popup);
      return !path || !skipPaths.has(path);
    });
    if (!next) {
      return claimed;
    }
    attempted.add(next.button);
    const { button, popup } = next;
    const path = claimButtonIdentity(button, popup);
    if (path) {
      skipPaths.add(path);
    }
    if (hasClicked) {
      await delay(CLAIM_QUEUE_GAP_MS);
    }
    if (button.offsetParent === null) {
      popup.click();
      await delay(250);
    }
    button.click();
    await waitWhile(() => button.isConnected && popup.contains(button), 4000);
    const didClaim = !button.isConnected || !popup.contains(button);
    return clickNext(didClaim ? claimed + 1 : claimed, true);
  };
  return clickNext(0, false);
}

/**
Wait for `.bp-popup__claim-btn` after the track shell is ready. COMPLETE
markers can paint (SSR) before CLAIM buttons (JS); remote scrapes must settle
here or a real 0 is indistinguishable from "buttons not painted yet".
*/
export function waitForBattlePassClaimButtons(
  document_: Document,
  options: { shouldSkipArpBoosts?: boolean } = {},
  timeoutMs = 8000,
): Promise<number> {
  const startedAt = Date.now();
  const countButtons = (): number =>
    listBattlePassClaimButtons({
      document: document_,
      ...(options.shouldSkipArpBoosts !== undefined && {
        shouldSkipArpBoosts: options.shouldSkipArpBoosts,
      }),
    }).length;
  return new Promise((resolve) => {
    const poll = (): void => {
      const count = countButtons();
      if (count > 0) {
        resolve(count);
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        resolve(countButtons());
        return;
      }
      setTimeout(poll, 250);
    };
    poll();
  });
}

function startPostBody(target: BattlePassStartTarget): Record<string, unknown> {
  const body: Record<string, unknown> = { ...target.body };
  if (target.csrfToken) {
    body._csrf_token = target.csrfToken;
  }
  return body;
}

/**
Enroll in the current Battle Pass via the scraped Start form. ARP progress
only counts after Start — call when account actions are enabled.
*/
export async function startBattlePassEnrollment(options: {
  battlePassPath?: string;
  startTarget?: BattlePassStartTarget;
} = {}): Promise<{
  started: boolean;
  battlePass?: BattlePassState;
  error?: string;
}> {
  const isOnBattlePassPage = location.pathname.includes('/battle-pass');
  let document_: Document | undefined;
  if (isOnBattlePassPage) {
    await waitForBattlePassDocument();
    document_ = document;
  } else {
    document_ = await fetchBattlePassDocument(options.battlePassPath);
  }
  if (!document_) {
    return { started: false, error: 'Could not load Battle Pass.' };
  }

  const target =
    options.startTarget ?? scrapeBattlePassStartTarget(document_);
  if (!target) {
    const alreadyStarted = scrapeBattlePassFromDocument(
      document_,
      options.battlePassPath ?? location.pathname,
    );
    if (alreadyStarted && alreadyStarted.needsStart !== true) {
      return { started: true, battlePass: alreadyStarted };
    }
    return { started: false, error: 'Start Battle Pass form not found.' };
  }

  const result = await startBattlePassReward(
    target.startPath,
    startPostBody(target),
  );
  if (!result.ok) {
    return {
      started: false,
      error: result.error ?? 'Start Battle Pass request failed.',
    };
  }

  // Re-fetch so claim UI / started banners replace the Start button.
  let after: BattlePassState | undefined;
  if (isOnBattlePassPage) {
    await waitForBattlePassDocument();
    after = scrapeBattlePassFromDocument(document, location.pathname);
  } else {
    const refreshed =
      (await fetchBattlePassDocument(options.battlePassPath)) ?? document_;
    after = scrapeBattlePassFromDocument(refreshed, options.battlePassPath);
  }
  if (after && after.needsStart !== true) {
    return { started: true, battlePass: after };
  }
  // POST succeeded but scrape still shows Start — treat as started so we
  // do not loop; next refresh will clear needsStart once the track paints.
  const fallback: BattlePassState = {
    readyToClaim: 0,
    readyToClaimArp: 0,
    url:
      options.battlePassPath ??
      after?.url ??
      battlePassControlCenterPath(location.pathname) ??
      target.startPath,
    scrapedAt: new Date().toISOString(),
  };
  if (after?.endsAt) {
    fallback.endsAt = after.endsAt;
  }
  if (after?.endsInText) {
    fallback.endsInText = after.endsInText;
  }
  return { started: true, battlePass: after ?? fallback };
}

/**
Claim ready Battle Pass rewards with the site's same-origin form POST
(`/battle-pass/claim/{instanceId}` + `_csrf_token`). From Control Center,
fetch the Battle Pass HTML for those forms — do not open the BP page.
*/
export async function claimAllBattlePassRewards(
  options: {
    shouldSkipArpBoosts?: boolean;
    readyClaims?: BattlePassReadyClaim[];
    battlePassPath?: string;
  } = {},
): Promise<{
  claimed: number;
  remaining: number;
  needsBattlePassPage?: boolean;
}> {
  const shouldSkipArpBoosts = options.shouldSkipArpBoosts === true;
  const isOnBattlePassPage = location.pathname.includes('/battle-pass');
  if (isOnBattlePassPage) {
    await waitForBattlePassClaimButtons(document, { shouldSkipArpBoosts });
  }

  const liveDocument = isOnBattlePassPage ? document : undefined;
  let fetchedDocument: Document | undefined;
  let targets: BattlePassReadyClaim[];
  if (isOnBattlePassPage) {
    targets = claimsFromLiveButtons(
      listBattlePassClaimButtons({ document, shouldSkipArpBoosts }),
    );
  } else {
    const path = await discoverBattlePassPath({
      knownUrl: options.battlePassPath,
    });
    fetchedDocument = await fetchBattlePassDocument(path);
    targets = fetchedDocument
      ? listReadyClaimsFromDocument(fetchedDocument).filter(
          (claim) => !shouldSkipArpBoosts || !claim.isArp,
        )
      : [];
    if (targets.every((claim) => !claim.claimPath)) {
      targets = (options.readyClaims ?? []).filter(
        (claim) =>
          Boolean(claim.claimPath) &&
          (!shouldSkipArpBoosts || !claim.isArp),
      );
    }
  }

  const endpoint = await discoverBattlePassClaimEndpoint(
    liveDocument ?? fetchedDocument,
  );
  const posted =
    targets.length > 0
      ? await claimReadyViaApi(targets, endpoint)
      : { claimed: 0, postedPaths: new Set<string>() };
  let claimed = posted.claimed;

  if (isOnBattlePassPage) {
    await waitWhile(
      () =>
        listBattlePassClaimButtons({ document, shouldSkipArpBoosts }).length >
        0,
      1500,
    );
    let remaining = listBattlePassClaimButtons({
      document,
      shouldSkipArpBoosts,
    }).length;
    if (remaining > 0) {
      claimed += await clickRemainingClaimButtons(document, {
        shouldSkipArpBoosts,
        skipPaths: posted.postedPaths,
      });
      await waitWhile(
        () =>
          listBattlePassClaimButtons({ document, shouldSkipArpBoosts })
            .length > 0,
        1500,
      );
      remaining = listBattlePassClaimButtons({
        document,
        shouldSkipArpBoosts,
      }).length;
    }
    return { claimed, remaining };
  }

  const uniqueTargets = new Set(
    targets.map((claim) => claimIdentity(claim)),
  ).size;
  return {
    claimed,
    remaining: Math.max(0, uniqueTargets - claimed),
  };
}

/**
Claimable Battle Pass ARP that All-ARP% multiplies.
*/
export function battlePassClaimableArp(
  battlePass: BattlePassState | undefined,
): number {
  return battlePass?.readyToClaimArp ?? 0;
}

/**
ARP Boosts still locked on the track (not yet claimable).
*/
export function battlePassLockedArpBoosts(
  battlePass: BattlePassState | undefined,
): number {
  return battlePass?.lockedArpBoosts ?? 0;
}

export function battlePassReadyNonArp(
  battlePass: BattlePassState | undefined,
): number {
  const ready = battlePass?.readyToClaim ?? 0;
  return Math.max(0, ready - battlePassClaimableArp(battlePass));
}

/**
True while ARP Boosts should stay unclaimed until All-ARP% is equipped.
*/
export function shouldSkipArpInBattlePassClaimAll(
  battlePass: BattlePassState | undefined,
  shouldWaitForAllArpSwap: boolean,
): boolean {
  return shouldWaitForAllArpSwap && battlePassClaimableArp(battlePass) > 0;
}

/**
Claim is offered when something is ready, except ARP-only while waiting
for an All-ARP% swap. Non-ARP rewards can still be claimed in that wait.
*/
export function shouldShowBattlePassClaimAll(
  battlePass: BattlePassState | undefined,
  shouldWaitForAllArpSwap: boolean,
): boolean {
  if (battlePassReadyNonArp(battlePass) > 0) {
    return true;
  }
  const ready = battlePass?.readyToClaim ?? 0;
  return ready > 0 && !shouldWaitForAllArpSwap;
}

/**
Skip-ARP must not say "all" or bare "rewards" — that implies claiming the
ARP Boosts we are holding for All-ARP%.
*/
export function battlePassClaimButtonLabel(
  shouldSkipArpBoosts: boolean,
  options?: { compact?: boolean },
): string {
  if (shouldSkipArpBoosts) {
    return options?.compact === true ? 'Claim non-ARP' : 'Claim non-ARP (hold Boosts)';
  }
  return options?.compact === true ? 'Claim all BP' : 'Claim all';
}

export function scrapeBattlePass(): BattlePassState | undefined {
  return location.pathname.includes('/battle-pass')
    ? scrapeBattlePassFromDocument(document, location.pathname)
    : undefined;
}

export function isBattlePassDocumentReady(document_: Document): boolean {
  // Popup shells paint before CLAIM / COMPLETE — those alone are not ready.
  // Start UI means the personal track loaded but is not enrolled yet.
  return hasBattlePassClaimUi(document_) || hasBattlePassStartUi(document_);
}

/**
COMPLETE / claimed markers can exist in SSR before JS paints CLAIM buttons.
A claimed-only shell is not a settled scrape unless claim-button wait finished
(true 0) or Start UI is showing.
*/
const battlePassLiveWait = { claimButtonsSettled: false };

export function isBattlePassLiveScrapeSettled(
  document_: Document,
): boolean {
  if (hasBattlePassStartUi(document_)) {
    return true;
  }
  if (!isBattlePassDocumentReady(document_)) {
    return false;
  }
  if (document_.querySelector('.bp-popup__claim-btn')) {
    return true;
  }
  return battlePassLiveWait.claimButtonsSettled;
}

export async function waitForBattlePassDocument(
  timeoutMs = 12_000,
): Promise<void> {
  battlePassLiveWait.claimButtonsSettled = false;
  if (!isBattlePassDocumentReady(document)) {
    await new Promise<void>((resolve) => {
      let isSettled = false;
      const observer = new MutationObserver(() => {
        if (isBattlePassDocumentReady(document)) {
          finish();
        }
      });
      const timer = setTimeout(finish, timeoutMs);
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
  if (!hasBattlePassStartUi(document)) {
    // Match remote iframe settle: wait for CLAIM to paint (or confirm none).
    await waitForBattlePassClaimButtons(document, {}, 4000);
  }
  battlePassLiveWait.claimButtonsSettled = true;
}

/**
Claim buttons are removed and `.bp-popup__claimed` appears after a successful
claim. Persist ready counts whenever that DOM changes so CC / optimizer
don't keep stale "claim N boosts" todos.
*/
export function battlePassClaimSignature(document_: Document): string {
  const { readyToClaim, readyToClaimArp } = countBattlePassClaims(document_);
  const { claimedArp, lockedArp } = countBattlePassArpTrack(document_);
  const needsStart = hasBattlePassStartUi(document_) ? '1' : '0';
  return `${readyToClaim}:${readyToClaimArp}:${lockedArp}:${claimedArp}:${needsStart}`;
}

const BP_VISIT_AT_KEY = 'ao-bp-visit-at';

export function markBattlePassPageVisit(at = new Date().toISOString()): void {
  try {
    sessionStorage.setItem(BP_VISIT_AT_KEY, at);
  } catch {
    // Private mode / quota — hydrate TTL still applies.
  }
}

export function peekBattlePassPageVisitAt(): string | undefined {
  try {
    return sessionStorage.getItem(BP_VISIT_AT_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function isBattlePassVisitNewerThanScrape(
  battlePass: { scrapedAt?: string } | undefined,
): boolean {
  const visitAt = peekBattlePassPageVisitAt();
  if (!visitAt) {
    return false;
  }
  const visitMs = Date.parse(visitAt);
  if (Number.isNaN(visitMs)) {
    return false;
  }
  const scrapedMs = Date.parse(battlePass?.scrapedAt ?? '');
  return Number.isNaN(scrapedMs) || visitMs > scrapedMs;
}

/**
Sync bridge for claim → navigate-away. `GM.setValue` is async and often loses
the unload race; sessionStorage is applied on the next `loadSiteState`.
*/
const BP_LIVE_SCRAPE_KEY = 'ao-bp-live-scrape';

function isBattlePassState(value: unknown): value is BattlePassState {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as BattlePassState).url === 'string' &&
    typeof (value as BattlePassState).scrapedAt === 'string' &&
    typeof (value as BattlePassState).readyToClaim === 'number' &&
    typeof (value as BattlePassState).readyToClaimArp === 'number'
  );
}

export function stashBattlePassLiveScrape(
  document_: Document = document,
  pageUrl: string = location.pathname,
): void {
  if (!pageUrl.includes('/battle-pass')) {
    return;
  }
  if (!isBattlePassLiveScrapeSettled(document_)) {
    return;
  }
  const scraped = scrapeBattlePassFromDocument(document_, pageUrl);
  if (!scraped) {
    return;
  }
  try {
    sessionStorage.setItem(BP_LIVE_SCRAPE_KEY, JSON.stringify(scraped));
  } catch {
    // Private mode / quota — GM persist is best-effort only.
  }
}

export function takeBattlePassLiveScrape(): BattlePassState | undefined {
  try {
    const raw = sessionStorage.getItem(BP_LIVE_SCRAPE_KEY);
    if (!raw) {
      return undefined;
    }
    sessionStorage.removeItem(BP_LIVE_SCRAPE_KEY);
    const parsed: unknown = JSON.parse(raw);
    return isBattlePassState(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function clearBattlePassLiveScrape(): void {
  try {
    sessionStorage.removeItem(BP_LIVE_SCRAPE_KEY);
  } catch {
    // ignore
  }
}

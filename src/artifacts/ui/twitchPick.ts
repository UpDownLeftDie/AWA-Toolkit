import { GM } from '$';

import {
  compileTwitchTitlePreferRegex,
  DEFAULT_TWITCH_PICK_RULE_ORDER,
  getArtifactSettings,
  type TwitchPickRule,
} from '../settings';
import { findActivityCard } from '../siteState/shared';
import { getFollowedTwitchLogins } from '../twitch/follows';
import { fetchTwitchStreamTitles, mergeStreamTitles } from '../twitch/streams';
import { showAoAlert, showAoToast } from './dialog';

const QUESTS_PATH = '/quests';
const TWITCH_HOST = /(^|\.)twitch\.tv$/i;

export type TwitchStreamGroup = 'featured' | 'hive' | 'nexus' | 'partner';

export type TwitchPickReason =
  | 'preferred'
  | TwitchPickRule
  | 'random';

export interface TwitchStream {
  login: string;
  displayName: string;
  title: string;
  url: string;
  group: TwitchStreamGroup;
}

export interface TwitchPick {
  stream: TwitchStream;
  reason: TwitchPickReason;
}

function twitchLoginFromHref(href: string): string | undefined {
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

function headingGroup(text: string): TwitchStreamGroup | undefined {
  const label = text.replaceAll(/\s+/g, ' ').trim();
  if (/^featured\b/i.test(label) || /^arena streamers\b/i.test(label)) {
    return 'featured';
  }
  if (/^hive\b/i.test(label)) {
    return 'hive';
  }
  if (/^nexus\b/i.test(label)) {
    return 'nexus';
  }
  return /^partners?\b/i.test(label) ? 'partner' : undefined;
}

function twitchWatchUrl(href: string, login: string): string {
  try {
    const url = new URL(href, location.origin);
    if (TWITCH_HOST.test(url.hostname)) {
      return url.href;
    }
  } catch {
    // Non-Twitch or unparsable href from the quests row.
  }
  return `https://www.twitch.tv/${login}`;
}

function streamFromRow(
  row: Element,
  group: TwitchStreamGroup,
): TwitchStream | undefined {
  const link = row.querySelector('a[href*="twitch.tv"]');
  const href = link?.getAttribute('href') ?? '';
  const login = twitchLoginFromHref(href);
  if (!login) {
    return undefined;
  }
  const details = row.querySelector('.quest-list__quest-details');
  const nameText =
    [...(details?.children ?? [])].find(
      (child) => !child.classList.contains('small'),
    )?.textContent ??
    row.querySelector('img')?.getAttribute('alt') ??
    link?.textContent;
  const title =
    details
      ?.querySelector('.small')
      ?.textContent.replaceAll(/\s+/g, ' ')
      .trim() ?? '';
  const displayName = nameText?.replaceAll(/\s+/g, ' ').trim() ?? login;
  const resolvedGroup =
    group === 'partner' &&
    (row.classList.contains('speed-boost') ||
      row.querySelector('.featured') !== null)
      ? 'featured'
      : group;
  return {
    login,
    displayName,
    title,
    url: twitchWatchUrl(href, login),
    group: resolvedGroup,
  };
}

export function scrapeLiveTwitchStreams(document_: Document): TwitchStream[] {
  const card = findActivityCard(document_, /^Watch Twitch$/i);
  if (!card) {
    return [];
  }
  const body = card.querySelector('.user-profile__card-body') ?? card;
  const streams: TwitchStream[] = [];
  const seen = new Set<string>();
  let group: TwitchStreamGroup = 'partner';

  for (const node of body.querySelectorAll(
    '.card-table-heading, .card-table-row',
  )) {
    if (node.classList.contains('card-table-heading')) {
      group = headingGroup(node.textContent) ?? group;
      continue;
    }
    const stream = streamFromRow(node, group);
    if (!stream || seen.has(stream.login)) {
      continue;
    }
    seen.add(stream.login);
    streams.push(stream);
  }
  return streams;
}

function pickRandom<T>(items: readonly T[]): T | undefined {
  if (items.length === 0) {
    return undefined;
  }
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const index = (bytes[0] ?? 0) % items.length;
  return items[index];
}

const DOUBLE_ARP_GROUPS: ReadonlySet<TwitchStreamGroup> = new Set([
  'featured',
  'hive',
  'nexus',
]);

function isDoubleArp(stream: TwitchStream): boolean {
  return DOUBLE_ARP_GROUPS.has(stream.group);
}

function isLoginMatch(stream: TwitchStream, login: string): boolean {
  return (
    stream.login === login ||
    stream.displayName.replaceAll(/\s+/g, '').toLowerCase() === login
  );
}

function isBlockedStream(
  stream: TwitchStream,
  blockedLogins: readonly string[],
): boolean {
  return blockedLogins.some((login) => isLoginMatch(stream, login));
}

function pickFromPool(
  streams: readonly TwitchStream[],
  reason: Exclude<TwitchPickReason, 'preferred'>,
  isMatch: (stream: TwitchStream) => boolean,
): TwitchPick | undefined {
  const stream = pickRandom(streams.filter((candidate) => isMatch(candidate)));
  return stream ? { stream, reason } : undefined;
}

function pickForRule(
  rule: TwitchPickRule,
  candidates: readonly TwitchStream[],
  followedLogins: ReadonlySet<string>,
  titleMatches: ((stream: TwitchStream) => boolean) | undefined,
): TwitchPick | undefined {
  if (rule === 'followed') {
    if (followedLogins.size === 0) {
      return undefined;
    }
    return pickFromPool(candidates, 'followed', (stream) =>
      followedLogins.has(stream.login),
    );
  }
  if (rule === 'doubleArpTitle') {
    if (!titleMatches) {
      return undefined;
    }
    return pickFromPool(
      candidates,
      'doubleArpTitle',
      (stream) => isDoubleArp(stream) && titleMatches(stream),
    );
  }
  if (rule === 'doubleArp') {
    return pickFromPool(candidates, 'doubleArp', isDoubleArp);
  }
  if (!titleMatches) {
    return undefined;
  }
  return pickFromPool(candidates, 'title', titleMatches);
}

export function pickTwitchStream(
  streams: readonly TwitchStream[],
  preferredLogins: readonly string[],
  blockedLogins: readonly string[],
  followedLogins: ReadonlySet<string>,
  titlePreferRegex?: RegExp,
  ruleOrder: readonly TwitchPickRule[] = DEFAULT_TWITCH_PICK_RULE_ORDER,
): TwitchPick | undefined {
  const candidates =
    blockedLogins.length === 0
      ? streams
      : streams.filter((stream) => !isBlockedStream(stream, blockedLogins));
  if (candidates.length === 0) {
    return undefined;
  }

  for (const preferred of preferredLogins) {
    const stream = candidates.find((candidate) =>
      isLoginMatch(candidate, preferred),
    );
    if (stream) {
      return { stream, reason: 'preferred' };
    }
  }

  const titleMatches = titlePreferRegex
    ? (stream: TwitchStream) => titlePreferRegex.test(stream.title)
    : undefined;

  for (const rule of ruleOrder) {
    const pick = pickForRule(rule, candidates, followedLogins, titleMatches);
    if (pick) {
      return pick;
    }
  }

  return pickFromPool(candidates, 'random', () => true);
}

function doubleArpGroupLabel(stream: TwitchStream): string {
  if (stream.group === 'featured') {
    return 'Featured';
  }
  return stream.group === 'nexus' ? 'Nexus' : 'Hive';
}

function pickReasonLabel(pick: TwitchPick, titlePattern: string): string {
  if (pick.reason === 'preferred') {
    return 'preferred';
  }
  if (pick.reason === 'followed') {
    return 'followed';
  }
  if (pick.reason === 'doubleArpTitle') {
    return `${doubleArpGroupLabel(pick.stream)}, 2x ARP, /${titlePattern}/i`;
  }
  if (pick.reason === 'doubleArp') {
    return `${doubleArpGroupLabel(pick.stream)}, 2x ARP`;
  }
  if (pick.reason === 'title') {
    return `/${titlePattern}/i`;
  }
  return 'random';
}

function isQuestsPage(): boolean {
  let path = location.pathname;
  while (path.endsWith('/') && path.length > 1) {
    path = path.slice(0, -1);
  }
  return path.endsWith('/quests') && !path.includes('/steam/quests');
}

async function loadTwitchStreamsDocument(): Promise<Document | undefined> {
  if (isQuestsPage()) {
    return document;
  }
  try {
    const response = await fetch(QUESTS_PATH, {
      headers: { Accept: 'text/html' },
    });
    return response.ok
      ? new DOMParser().parseFromString(await response.text(), 'text/html')
      : undefined;
  } catch (error) {
    console.warn('[AWA Toolkit] Failed to fetch Twitch streams', error);
    return undefined;
  }
}

export async function handleOpenTwitchStream(): Promise<void> {
  const settings = await getArtifactSettings();
  const questsDocument = await loadTwitchStreamsDocument();
  if (!questsDocument) {
    await showAoAlert(
      'Could not load the Quests page to find live Twitch streams.',
    );
    return;
  }
  const scraped = scrapeLiveTwitchStreams(questsDocument);
  const [titles, followedLogins] = await Promise.all([
    fetchTwitchStreamTitles(scraped.map((stream) => stream.login)),
    getFollowedTwitchLogins(),
  ]);
  const streams = mergeStreamTitles(scraped, titles);
  const titlePreferRegex = compileTwitchTitlePreferRegex(
    settings.twitchTitlePreferPattern,
  );
  const pick = pickTwitchStream(
    streams,
    settings.preferredTwitchStreamers,
    settings.blockedTwitchStreamers,
    followedLogins,
    titlePreferRegex,
    settings.twitchPickRuleOrder,
  );
  if (!pick) {
    await showAoAlert(
      streams.length > 0
        ? 'Every listed live stream is on your Never watch list. Remove a block or wait for someone else to go live.'
        : 'No live participating Twitch streams were listed. Try again when someone is online.',
    );
    return;
  }
  showAoToast(
    `Opening ${pick.stream.displayName} (${pickReasonLabel(pick, settings.twitchTitlePreferPattern)})`,
  );
  await GM.openInTab(pick.stream.url, { active: true });
}

export function bindOpenTwitchButtons(root: ParentNode): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '.ao-twitch-btn',
  )) {
    button.addEventListener('click', () => {
      if (button.disabled) {
        return;
      }
      button.disabled = true;
      const previous = button.textContent;
      button.textContent = 'Picking…';
      void handleOpenTwitchStream().finally(() => {
        button.disabled = false;
        button.textContent = previous;
      });
    });
  }
}

import { GM } from '$';

import {
  loadAchievementSnapshot,
  unearnedTwitchAchievementGroups,
  type TwitchAchievementStreamGroup,
} from '../../achievements';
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

export type TwitchPickReason = TwitchPickRule | 'random';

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

type TwitchRankableStream = Pick<
  TwitchStream,
  'login' | 'displayName' | 'title' | 'group'
>;
type TwitchTitleMatcher = (
  stream: Pick<TwitchStream, 'title'>,
) => boolean;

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
      // Unknown headings (special events) keep prior group for Open-stream
      // scrape only — list sorting treats each heading as its own section.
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

export interface TwitchPreferenceContext {
  preferredLogins: readonly string[];
  blockedLogins: readonly string[];
  followedLogins: ReadonlySet<string>;
  titlePreferRegex?: RegExp;
  ruleOrder: readonly TwitchPickRule[];
  /**
  Hive / Nexus sections still needed for watch-hour achievements.
  */
  unearnedAchievementGroups: ReadonlySet<TwitchAchievementStreamGroup>;
}

function isUnearnedAchievementGroup(
  group: TwitchStreamGroup,
  unearnedGroups: ReadonlySet<TwitchAchievementStreamGroup>,
): group is TwitchAchievementStreamGroup {
  return (
    (group === 'hive' || group === 'nexus') && unearnedGroups.has(group)
  );
}

function preferredListIndex(
  stream: Pick<TwitchStream, 'login' | 'displayName'>,
  preferredLogins: readonly string[],
): number {
  return preferredLogins.findIndex((login) =>
    isLoginMatch(stream as TwitchStream, login),
  );
}

function doesStreamMatchRule(
  rule: TwitchPickRule,
  stream: TwitchRankableStream,
  preferredLogins: readonly string[],
  followedLogins: ReadonlySet<string>,
  titleMatches: TwitchTitleMatcher | undefined,
): boolean {
  if (rule === 'preferred') {
    return preferredListIndex(stream, preferredLogins) !== -1;
  }
  if (rule === 'followed') {
    return followedLogins.has(stream.login);
  }
  if (rule === 'doubleArpTitle') {
    return Boolean(
      titleMatches?.(stream) && DOUBLE_ARP_GROUPS.has(stream.group),
    );
  }
  if (rule === 'doubleArp') {
    return DOUBLE_ARP_GROUPS.has(stream.group);
  }
  return Boolean(titleMatches?.(stream));
}

/**
Within the first matching rule, break ties so broader rules (e.g. 2× ARP)
still prefer title → preferred list → followed among equals.
*/
function softRuleTiebreakOrder(
  stream: TwitchRankableStream,
  preferredLogins: readonly string[],
  followedLogins: ReadonlySet<string>,
  titleMatches: TwitchTitleMatcher | undefined,
  unearnedAchievementGroups: ReadonlySet<TwitchAchievementStreamGroup>,
  options: { doesScoreUnearned: boolean },
): number {
  const isUnearnedPreferred =
    options.doesScoreUnearned &&
    isUnearnedAchievementGroup(stream.group, unearnedAchievementGroups);
  const doesMatchTitle = Boolean(titleMatches?.(stream));
  const preferredIndex = preferredListIndex(stream, preferredLogins);
  const isFollowed = followedLogins.has(stream.login);
  return (
    (isUnearnedPreferred ? 0 : 100_000) +
    (doesMatchTitle ? 0 : 10_000) +
    (preferredIndex === -1 ? 1000 : preferredIndex) +
    (isFollowed ? 0 : 1)
  );
}

/**
Within a rule, break ties: 2× unearned → title → preferred list → followed.
*/
function softRuleOrder(
  rule: TwitchPickRule,
  ruleIndex: number,
  stream: TwitchRankableStream,
  preferredLogins: readonly string[],
  followedLogins: ReadonlySet<string>,
  titleMatches: TwitchTitleMatcher | undefined,
  unearnedAchievementGroups: ReadonlySet<TwitchAchievementStreamGroup>,
): number {
  const ruleBase = ruleIndex * 1_000_000;
  return (
    ruleBase +
    softRuleTiebreakOrder(
      stream,
      preferredLogins,
      followedLogins,
      titleMatches,
      unearnedAchievementGroups,
      {
        doesScoreUnearned: rule === 'doubleArp' || rule === 'doubleArpTitle',
      },
    )
  );
}

/**
Lower `tier` then lower `order` = higher preference (for within-section sort).
tier 0 soft rule, 1 other, 2 never-watch.
*/
export function twitchStreamPreferenceRank(
  stream: TwitchRankableStream,
  context: TwitchPreferenceContext,
): { tier: number; order: number } {
  if (
    context.blockedLogins.some((login) =>
      isLoginMatch(stream as TwitchStream, login),
    )
  ) {
    return { tier: 2, order: 0 };
  }
  const preferRegex = context.titlePreferRegex;
  const titleMatches = preferRegex
    ? (candidate: Pick<TwitchStream, 'title'>) => preferRegex.test(candidate.title)
    : undefined;
  for (const [index, rule] of context.ruleOrder.entries()) {
    if (
      doesStreamMatchRule(
        rule,
        stream,
        context.preferredLogins,
        context.followedLogins,
        titleMatches,
      )
    ) {
      return {
        tier: 0,
        order: softRuleOrder(
          rule,
          index,
          stream,
          context.preferredLogins,
          context.followedLogins,
          titleMatches,
          context.unearnedAchievementGroups,
        ),
      };
    }
  }
  return { tier: 1, order: 0 };
}

export function compareTwitchPreferenceRanks(
  left: { tier: number; order: number; index: number },
  right: { tier: number; order: number; index: number },
): number {
  if (left.tier !== right.tier) {
    return left.tier - right.tier;
  }
  if (left.order !== right.order) {
    return left.order - right.order;
  }
  return left.index - right.index;
}

/**
Map a section heading label to a stream group. Unknown headings (special
events, etc.) return undefined — callers should not inherit the previous
section's group for ranking.
*/
export function twitchHeadingGroup(
  text: string,
): TwitchStreamGroup | undefined {
  return headingGroup(text);
}

function pickFromPool(
  streams: readonly TwitchStream[],
  reason: TwitchPickReason,
  isMatch: (stream: TwitchStream) => boolean,
): TwitchPick | undefined {
  const stream = pickRandom(streams.filter((candidate) => isMatch(candidate)));
  return stream ? { stream, reason } : undefined;
}

function pickPreferred(
  candidates: readonly TwitchStream[],
  preferredLogins: readonly string[],
): TwitchPick | undefined {
  for (const preferred of preferredLogins) {
    const stream = candidates.find((candidate) =>
      isLoginMatch(candidate, preferred),
    );
    if (stream) {
      return { stream, reason: 'preferred' };
    }
  }
  return undefined;
}

/**
Narrow a candidate pool: unearned Hive/Nexus → title → preferred → followed.
*/
function narrowBySoftTiebreakers(
  pool: readonly TwitchStream[],
  preferredLogins: readonly string[],
  followedLogins: ReadonlySet<string>,
  titleMatches: ((stream: TwitchStream) => boolean) | undefined,
  unearnedAchievementGroups: ReadonlySet<TwitchAchievementStreamGroup>,
  options: { doesPreferUnearned: boolean },
): TwitchStream[] {
  let current = [...pool];
  if (options.doesPreferUnearned && unearnedAchievementGroups.size > 0) {
    const unearned = current.filter((stream) =>
      isUnearnedAchievementGroup(stream.group, unearnedAchievementGroups),
    );
    if (unearned.length > 0) {
      current = unearned;
    }
  }
  if (titleMatches) {
    const titled = current.filter((stream) => titleMatches(stream));
    if (titled.length > 0) {
      current = titled;
    }
  }
  const preferred = current.filter(
    (stream) => preferredListIndex(stream, preferredLogins) !== -1,
  );
  if (preferred.length > 0) {
    return preferred.toSorted(
      (left, right) =>
        preferredListIndex(left, preferredLogins) -
        preferredListIndex(right, preferredLogins),
    );
  }
  const followed = current.filter((stream) =>
    followedLogins.has(stream.login),
  );
  return followed.length > 0 ? followed : current;
}

function pickDoubleArpPool(
  candidates: readonly TwitchStream[],
  reason: 'doubleArp' | 'doubleArpTitle',
  isMatch: (stream: TwitchStream) => boolean,
  preferredLogins: readonly string[],
  followedLogins: ReadonlySet<string>,
  titleMatches: ((stream: TwitchStream) => boolean) | undefined,
  unearnedAchievementGroups: ReadonlySet<TwitchAchievementStreamGroup>,
): TwitchPick | undefined {
  const matched = candidates.filter((stream) => isMatch(stream));
  if (matched.length === 0) {
    return undefined;
  }
  const pool = narrowBySoftTiebreakers(
    matched,
    preferredLogins,
    followedLogins,
    // doubleArpTitle already requires title; skip re-filtering.
    reason === 'doubleArp' ? titleMatches : undefined,
    unearnedAchievementGroups,
    { doesPreferUnearned: true },
  );
  if (preferredLogins.length > 0) {
    const preferred = pickPreferred(pool, preferredLogins);
    if (preferred) {
      return { stream: preferred.stream, reason };
    }
  }
  const stream = pickRandom(pool);
  return stream ? { stream, reason } : undefined;
}

function pickForRule(
  rule: TwitchPickRule,
  candidates: readonly TwitchStream[],
  preferredLogins: readonly string[],
  followedLogins: ReadonlySet<string>,
  titleMatches: ((stream: TwitchStream) => boolean) | undefined,
  unearnedAchievementGroups: ReadonlySet<TwitchAchievementStreamGroup>,
): TwitchPick | undefined {
  if (rule === 'preferred') {
    if (preferredLogins.length === 0) {
      return undefined;
    }
    return pickPreferred(candidates, preferredLogins);
  }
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
    return pickDoubleArpPool(
      candidates,
      'doubleArpTitle',
      (stream) => isDoubleArp(stream) && titleMatches(stream),
      preferredLogins,
      followedLogins,
      titleMatches,
      unearnedAchievementGroups,
    );
  }
  if (rule === 'doubleArp') {
    return pickDoubleArpPool(
      candidates,
      'doubleArp',
      isDoubleArp,
      preferredLogins,
      followedLogins,
      titleMatches,
      unearnedAchievementGroups,
    );
  }
  if (!titleMatches) {
    return undefined;
  }
  const titled = candidates.filter((stream) => titleMatches(stream));
  if (titled.length === 0) {
    return undefined;
  }
  const pool = narrowBySoftTiebreakers(
    titled,
    preferredLogins,
    followedLogins,
    undefined,
    unearnedAchievementGroups,
    { doesPreferUnearned: false },
  );
  const preferred = pickPreferred(pool, preferredLogins);
  if (preferred) {
    return { stream: preferred.stream, reason: 'title' };
  }
  return pickFromPool(pool, 'title', () => true);
}

export interface PickTwitchStreamOptions {
  preferredLogins?: readonly string[];
  blockedLogins?: readonly string[];
  followedLogins?: ReadonlySet<string>;
  titlePreferRegex?: RegExp;
  ruleOrder?: readonly TwitchPickRule[];
  unearnedAchievementGroups?: ReadonlySet<TwitchAchievementStreamGroup>;
}

export function pickTwitchStream(
  streams: readonly TwitchStream[],
  options: PickTwitchStreamOptions = {},
): TwitchPick | undefined {
  const preferredLogins = options.preferredLogins ?? [];
  const blockedLogins = options.blockedLogins ?? [];
  const followedLogins = options.followedLogins ?? new Set<string>();
  const ruleOrder = options.ruleOrder ?? DEFAULT_TWITCH_PICK_RULE_ORDER;
  const unearnedAchievementGroups =
    options.unearnedAchievementGroups ?? new Set<TwitchAchievementStreamGroup>();
  const titlePreferRegex = options.titlePreferRegex;

  const candidates =
    blockedLogins.length === 0
      ? streams
      : streams.filter((stream) => !isBlockedStream(stream, blockedLogins));
  if (candidates.length === 0) {
    return undefined;
  }

  const titleMatches = titlePreferRegex
    ? (stream: TwitchStream) => titlePreferRegex.test(stream.title)
    : undefined;

  for (const rule of ruleOrder) {
    const pick = pickForRule(
      rule,
      candidates,
      preferredLogins,
      followedLogins,
      titleMatches,
      unearnedAchievementGroups,
    );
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
  const [titles, followedLogins, achievementSnapshot] = await Promise.all([
    fetchTwitchStreamTitles(scraped.map((stream) => stream.login)),
    getFollowedTwitchLogins(),
    loadAchievementSnapshot(),
  ]);
  const streams = mergeStreamTitles(scraped, titles);
  const titlePreferRegex = compileTwitchTitlePreferRegex(
    settings.twitchTitlePreferPattern,
  );
  const pick = pickTwitchStream(streams, {
    preferredLogins: settings.preferredTwitchStreamers,
    blockedLogins: settings.blockedTwitchStreamers,
    followedLogins,
    ...(titlePreferRegex && { titlePreferRegex }),
    ruleOrder: settings.twitchPickRuleOrder,
    unearnedAchievementGroups: unearnedTwitchAchievementGroups(
      achievementSnapshot,
    ),
  });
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

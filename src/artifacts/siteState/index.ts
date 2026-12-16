import { GM } from "$";
import { resolveSiteStateSteamFreeToPlay } from "../steamApp";
import {
  applyRedeemableArpFromDocument,
  arpLogSignature,
  isArpLogDocumentReady,
  mergeArpLogScrape,
  scrapeArpLogFromDocument,
  waitForArpLogDocument,
} from "./arpLog";
import {
  applyBattlePassEndFromDocument,
  applyBattlePassStartHintFromDocument,
  battlePassClaimSignature,
  clearBattlePassLiveScrape,
  isBattlePassLiveScrapeSettled,
  markBattlePassPageVisit,
  mergeBattlePassLiveScrape,
  mergeBattlePassScrape,
  scrapeBattlePass,
  stashBattlePassLiveScrape,
  takeBattlePassLiveScrape,
  waitForBattlePassDocument,
} from "./battlePass";
import {
  applyArpLogActivityCaps,
  controlCenterActivitySignature,
  isControlCenterActivityReady,
  isControlCenterDocumentReady,
  scrapeControlCenterCaps,
  scrapeWatchTwitchProgressFromDocument,
  waitForControlCenterDocument,
} from "./caps";
import {
  communityEventSignature,
  isCommunityEventDocumentReady,
  mergeCommunityEventScrape,
  reconcileCommunityEventWithArpLog,
  scrapeCommunityEventFromDocument,
  scrapeLiveCommunityEventBanner,
  waitForCommunityEventDocument,
  adoptLiveCommunityEventBanner,
} from "./communityEvent";
import { applyDailyQuestsFromDocument } from "./dailyQuests";
import {
  applyGameVaultDocument,
  isGameVaultDocumentReady,
  scrapeUserArpTierFromDocument,
  waitForGameVaultDocument,
} from "./gameVault";
import {
  applyMarketplaceFragmentsDocument,
  hasMarketplaceFragmentPurchaseAttributes,
  isMarketplaceFragmentsPath,
  waitForMarketplaceFragmentsDocument,
} from "./marketplaceFragments";
import {
  applySteamQuestDetailFromDocument,
  applySteamQuestsFromDocument,
  hasSteamPlayEligibilitySignal,
  steamQuestsCapFromRows,
  waitForSteamQuestDetailDocument,
} from "./steamQuests";
import type {
  ActivityCapState,
  ActivityKey,
  CapStatus,
  SiteState,
} from "./types";

const SITE_STATE_KEY = "artifactSiteState";

const DEFAULT_CAPS: ActivityCapState = {
  timeOnSite: "unknown",
  steamQuests: "unknown",
  watchTwitch: "unknown",
  dailyCalendar: "unknown",
  discordPoll: "unknown",
  dailyQuests: "unknown",
  steamCommunityEvent: "unknown",
};

function normalizeCaps(raw: unknown): ActivityCapState {
  const caps = (raw ?? {}) as Partial<ActivityCapState> & {
    communityEvent?: CapStatus;
  };
  return {
    ...DEFAULT_CAPS,
    ...caps,
    dailyQuests: caps.dailyQuests ?? caps.communityEvent ?? "unknown",
    steamCommunityEvent: caps.steamCommunityEvent ?? "unknown",
  };
}

function isSiteState(value: unknown): value is SiteState {
  return typeof value === "object" && !!value && "caps" in value;
}

/**
Strip legacy GM `updatedAt` — freshness is per-resource stamps only.
*/
function withoutLegacyUpdatedAt(state: SiteState): SiteState {
  const payload = { ...state } as SiteState & { updatedAt?: string };
  delete payload.updatedAt;
  return payload;
}

export async function loadSiteState(): Promise<SiteState | undefined> {
  const raw: string | SiteState | undefined = await GM.getValue(SITE_STATE_KEY);
  // Claim → navigate often loses the async GM write. Only consume the sync
  // bridge after leaving the BP page — on-page loads must not steal it before
  // setValue finishes.
  const liveScrape = location.pathname.includes("/battle-pass")
    ? undefined
    : takeBattlePassLiveScrape();
  if (!raw) {
    return liveScrape
      ? { ...emptySiteState(), battlePass: liveScrape }
      : undefined;
  }
  try {
    const parsed: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!isSiteState(parsed)) {
      return liveScrape
        ? { ...emptySiteState(), battlePass: liveScrape }
        : undefined;
    }
    const cleaned = withoutLegacyUpdatedAt(parsed);
    const withCaps: SiteState = {
      ...cleaned,
      caps: normalizeCaps(cleaned.caps),
    };
    if (!liveScrape) {
      return withCaps;
    }
    return {
      ...withCaps,
      battlePass: mergeBattlePassLiveScrape(liveScrape, withCaps.battlePass),
    };
  } catch {
    return liveScrape
      ? { ...emptySiteState(), battlePass: liveScrape }
      : undefined;
  }
}

export async function saveSiteState(state: SiteState): Promise<void> {
  await GM.setValue(SITE_STATE_KEY, JSON.stringify(withoutLegacyUpdatedAt(state)));
}

function applyWatchTwitchFromDocument(next: SiteState): void {
  const progress = scrapeWatchTwitchProgressFromDocument(
    document,
    next.watchTwitch,
  );
  if (progress) {
    next.watchTwitch = progress;
  }
}

function applyControlCenterPage(next: SiteState): void {
  if (!isControlCenterDocumentReady(document)) {
    return;
  }
  Object.assign(next.caps, scrapeControlCenterCaps());
  applySteamQuestsFromDocument(next, document);
  applyDailyQuestsFromDocument(next, document);
  applyWatchTwitchFromDocument(next);
  applyBattlePassEndFromDocument(next, document);
  applyBattlePassStartHintFromDocument(next, document);
  // Caps TTL must not advance on BP / ARP Log / vault visits — only here.
  next.capsScrapedAt = new Date().toISOString();
  const banner = scrapeLiveCommunityEventBanner(document);
  if (banner) {
    next.caps.steamCommunityEvent = "available";
    if (next.communityEvent && !next.communityEvent.isLive) {
      next.communityEvent = adoptLiveCommunityEventBanner(
        next.communityEvent,
        banner,
      );
    }
    return;
  }
  // Banner miss is not proof the event ended — widgets can paint first.
  // Keep a live cached event; the event-page scrape is what ends it.
  if (!next.communityEvent?.isLive) {
    next.caps.steamCommunityEvent = "capped";
  }
}

function applyCommunityEventPage(next: SiteState): void {
  const scraped = scrapeCommunityEventFromDocument(document, location.pathname);
  const event = mergeCommunityEventScrape(scraped, next.communityEvent, {
    source: "visit",
  });
  next.communityEvent = event;
  next.caps.steamCommunityEvent = event.isLive ? "available" : "capped";
}

function applyBattlePassLivePage(
  next: SiteState,
  path: string,
  shouldSkipUnsettled: boolean,
): void {
  if (!path.includes("/battle-pass")) {
    return;
  }
  if (shouldSkipUnsettled && !isBattlePassLiveScrapeSettled(document)) {
    // COMPLETE-only shell — keep cached ready counts until CLAIM paints.
    return;
  }
  const battlePass = scrapeBattlePass();
  if (!battlePass) {
    return;
  }
  next.battlePass = mergeBattlePassScrape(battlePass, next.battlePass);
  markBattlePassPageVisit(battlePass.scrapedAt);
}

export function applyLiveDocumentToSiteState(
  next: SiteState,
  options: { skipUnsettledBattlePass?: boolean } = {},
): void {
  const path = location.pathname;

  const userArpTier = scrapeUserArpTierFromDocument(document);
  if (userArpTier !== undefined) {
    next.userArpTier = userArpTier;
  }
  applyRedeemableArpFromDocument(next, document);

  if (path.includes("/control-center") && !path.includes("/battle-pass")) {
    applyControlCenterPage(next);
  }

  if (
    path.includes("/steam/questsetup") ||
    path.includes("/rewards/terms") ||
    path.includes("/faq-contact")
  ) {
    applyWatchTwitchFromDocument(next);
  }

  if (path.includes("/marketplace") || path.includes("/game-vault")) {
    applyGameVaultDocument(next, document);
  }
  if (
    isMarketplaceFragmentsPath(path, location.search) ||
    path.includes("/marketplace")
  ) {
    applyMarketplaceFragmentsDocument(next, document);
  }

  applyBattlePassLivePage(next, path, options.skipUnsettledBattlePass === true);

  if (path.includes("/arp-log") && isArpLogDocumentReady(document)) {
    // The page defaults to its 10 most recent rows unless the user added
    // from/to params — merge so a plain visit doesn't clobber a wider
    // background-fetched window. Skip before the table exists: an empty
    // scrape would still stamp scrapedAt and hide a just-cast Discord vote.
    next.arpLog = mergeArpLogScrape(
      scrapeArpLogFromDocument(document),
      next.arpLog,
    );
  }

  if (path.includes("/steam/community-event")) {
    applyCommunityEventPage(next);
  }

  if (/\/steam\/quests\/.+/.test(path)) {
    applySteamQuestDetailFromDocument(next, document, path);
  }

  next.caps = applyArpLogActivityCaps(next.caps, next.arpLog);

  if (next.communityEvent) {
    next.communityEvent = reconcileCommunityEventWithArpLog(
      next.communityEvent,
      next.arpLog,
    );
  }
}

export async function refreshSiteStateFromPage(): Promise<SiteState> {
  const previous = (await loadSiteState()) ?? emptySiteState();

  if (location.pathname.includes("/arp-log")) {
    await waitForArpLogDocument();
  }
  if (location.pathname.includes("/battle-pass")) {
    await waitForBattlePassDocument();
  }
  if (location.pathname.includes("/steam/community-event")) {
    await waitForCommunityEventDocument();
  }
  if (
    location.pathname.includes("/control-center") &&
    !location.pathname.includes("/battle-pass")
  ) {
    await waitForControlCenterDocument();
  }
  if (/\/steam\/quests\/.+/.test(location.pathname)) {
    await waitForSteamQuestDetailDocument();
  }
  if (
    location.pathname.includes("/game-vault") ||
    location.pathname.includes("/marketplace/game-vault")
  ) {
    await waitForGameVaultDocument();
  }
  if (
    isMarketplaceFragmentsPath(location.pathname, location.search) &&
    !location.pathname.includes("/game-vault")
  ) {
    await waitForMarketplaceFragmentsDocument();
  }

  const next: SiteState = {
    ...previous,
    caps: { ...previous.caps },
  };
  applyLiveDocumentToSiteState(next);
  await saveSiteState(next);
  return next;
}

/**
`onPersist` runs after every persisted refresh (e.g. ASCE hours) — caller
hook instead of importing `asce.ts` here (circular with this module).
*/
function watchLiveSiteStatePage(options: {
  isPage: boolean;
  datasetFlag:
    | "aoBpWatch"
    | "aoCcWatch"
    | "aoArpWatch"
    | "aoCeWatch"
    | "aoVaultWatch"
    | "aoMarketWatch"
    | "aoQuestWatch";
  isReady: (document_: Document) => boolean;
  signature: (document_: Document) => string;
  waitForReady: () => Promise<void>;
  onPersist?: (state: SiteState) => void | Promise<void>;
  clickSelector?: string;
}): void {
  if (!options.isPage || (document.documentElement.dataset[options.datasetFlag] === "1")) {
    return;
  }
  document.documentElement.dataset[options.datasetFlag] = "1";

  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let lastSignature = "";
  let lastPersistedReadyToClaim: number | undefined;
  let isPersisting = false;
  let isPendingAfterPersist = false;

  const persistIfChanged = async (): Promise<void> => {
    if (!options.isReady(document)) {
      return;
    }
    const signature = options.signature(document);
    if (signature === lastSignature) {
      return;
    }
    if (isPersisting) {
      isPendingAfterPersist = true;
      return;
    }
    isPersisting = true;
    try {
      // Sync backup before the async GM write — unload often aborts setValue.
      if (options.datasetFlag === "aoBpWatch") {
        stashBattlePassLiveScrape();
      }
      const state = await refreshSiteStateFromPage();
      lastSignature = signature;
      if (options.datasetFlag === "aoBpWatch") {
        lastPersistedReadyToClaim = state.battlePass?.readyToClaim ?? 0;
        clearBattlePassLiveScrape();
      }
      await options.onPersist?.(state);
    } finally {
      isPersisting = false;
      if (isPendingAfterPersist) {
        isPendingAfterPersist = false;
        void persistIfChanged();
      }
    }
  };

  const schedule = (): void => {
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      void persistIfChanged();
    }, 250);
  };

  const flushOnLeave = (): void => {
    if (options.datasetFlag === "aoBpWatch") {
      // Claim → back before DOM drops CLAIM: do not stash a higher count than
      // the last successful persist (that resurrected "Claim 1" on the next page).
      const signature = options.isReady(document)
        ? options.signature(document)
        : "";
      const readyToClaim = signature
        ? Number(signature.split(":", 1)[0] ?? Number.NaN)
        : Number.NaN;
      const shouldStash =
        lastPersistedReadyToClaim === undefined ||
        Number.isNaN(readyToClaim) ||
        readyToClaim <= lastPersistedReadyToClaim;
      if (shouldStash) {
        stashBattlePassLiveScrape();
      }
    }
    if (debounceTimer !== undefined) {
      clearTimeout(debounceTimer);
      debounceTimer = undefined;
    }
    void persistIfChanged();
  };

  // Claim → navigate: debounce/async GM often lose the race; stash is sync.
  window.addEventListener("pagehide", flushOnLeave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushOnLeave();
    }
  });

  void (async () => {
    await options.waitForReady();
    await persistIfChanged();
    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    if (!options.clickSelector) {
      return;
    }
    const clickSelector = options.clickSelector;
    document.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) {
          return;
        }
        if (!target.closest(clickSelector)) {
          return;
        }
        // Wait for the claim AJAX to remove the button, then persist — the
        // 250ms debounce alone often fires before the DOM updates.
        void (async () => {
          const before = options.signature(document);
          const startedAt = Date.now();
          while (Date.now() - startedAt < 5000) {
            await new Promise<void>((resolve) => {
              setTimeout(resolve, 100);
            });
            if (options.signature(document) !== before) {
              if (options.datasetFlag === "aoBpWatch") {
                stashBattlePassLiveScrape();
              }
              await persistIfChanged();
              return;
            }
          }
          schedule();
        })();
      },
      { capture: true },
    );
  })();
}

/**
Keep Battle Pass ready-to-claim counts in sync while the user claims on the
live page (CLAIM buttons disappear / COMPLETE markers appear).
*/
export function watchBattlePassPage(
  onPersist?: (state: SiteState) => void | Promise<void>,
): void {
  watchLiveSiteStatePage({
    isPage: location.pathname.includes("/battle-pass"),
    datasetFlag: "aoBpWatch",
    isReady: isBattlePassLiveScrapeSettled,
    signature: battlePassClaimSignature,
    waitForReady: async () => {
      markBattlePassPageVisit();
      await waitForBattlePassDocument();
    },
    ...(onPersist && { onPersist }),
    clickSelector: ".bp-popup__claim-btn",
  });
}

/**
Keep Control Center caps / Watch Twitch in sync while the user stays on the
page (jQuery fills empty SSR spans; twitch ticks update status text).
*/
export function watchControlCenterPage(
  onPersist?: (state: SiteState) => void | Promise<void>,
): void {
  watchLiveSiteStatePage({
    isPage:
      location.pathname.includes("/control-center") &&
      !location.pathname.includes("/battle-pass"),
    datasetFlag: "aoCcWatch",
    isReady: isControlCenterActivityReady,
    signature: controlCenterActivitySignature,
    waitForReady: waitForControlCenterDocument,
    ...(onPersist && { onPersist }),
  });
}

/**
Persist Discord Poll / calendar earns when the ARP Log table paints.
`@run-at document-start` otherwise stamps an empty scrape as fresh.
*/
export function watchArpLogPage(
  onPersist?: (state: SiteState) => void | Promise<void>,
): void {
  watchLiveSiteStatePage({
    isPage: location.pathname.includes("/arp-log"),
    datasetFlag: "aoArpWatch",
    isReady: isArpLogDocumentReady,
    signature: arpLogSignature,
    waitForReady: waitForArpLogDocument,
    ...(onPersist && { onPersist }),
  });
}

/**
Keep community-event personal hours / unlock badges / awards in sync while
the live page paints (`#personal-hours`, carousel). One-shot scrapes at
document-start miss client-filled hours and leave All-ARP% unscheduled.
*/
export function watchCommunityEventPage(
  onPersist?: (state: SiteState) => void | Promise<void>,
): void {
  watchLiveSiteStatePage({
    isPage: location.pathname.includes("/steam/community-event"),
    datasetFlag: "aoCeWatch",
    isReady: isCommunityEventDocumentReady,
    signature: communityEventSignature,
    waitForReady: waitForCommunityEventDocument,
    ...(onPersist && { onPersist }),
  });
}

export function watchGameVaultPage(
  onPersist?: (state: SiteState) => void | Promise<void>,
): void {
  watchLiveSiteStatePage({
    isPage:
      location.pathname.includes("/game-vault") ||
      location.pathname.includes("/marketplace/game-vault"),
    datasetFlag: "aoVaultWatch",
    isReady: isGameVaultDocumentReady,
    signature: (document_) =>
      [
        isGameVaultDocumentReady(document_) ? "1" : "0",
        document_.querySelectorAll("[data-product-price]").length,
        /already claimed a game this month/i.test(
          document_.body.textContent,
        )
          ? "1"
          : "0",
      ].join(":"),
    waitForReady: waitForGameVaultDocument,
    ...(onPersist && { onPersist }),
  });
}

export function watchMarketplaceFragmentsPage(
  onPersist?: (state: SiteState) => void | Promise<void>,
): void {
  watchLiveSiteStatePage({
    isPage:
      isMarketplaceFragmentsPath(location.pathname, location.search) &&
      !location.pathname.includes("/game-vault"),
    datasetFlag: "aoMarketWatch",
    isReady: (document_) =>
      hasMarketplaceFragmentPurchaseAttributes(document_) ||
      document_.querySelectorAll("[data-product-price]").length === 0,
    signature: (document_) =>
      [...document_.querySelectorAll<HTMLElement>("[data-product-purchased]")]
        .map(
          (node) =>
            `${node.dataset.productId ?? ""}:${node.dataset.productPurchased ?? ""}`,
        )
        .join("|"),
    waitForReady: waitForMarketplaceFragmentsDocument,
    ...(onPersist && { onPersist }),
  });
}

export function watchSteamQuestDetailPage(
  onPersist?: (state: SiteState) => void | Promise<void>,
): void {
  watchLiveSiteStatePage({
    isPage: /\/steam\/quests\/.+/.test(location.pathname),
    datasetFlag: "aoQuestWatch",
    isReady: hasSteamPlayEligibilitySignal,
    signature: (document_) =>
      [
        hasSteamPlayEligibilitySignal(document_) ? "1" : "0",
        document_.querySelector(".btn-start-quest, a[href^=\"steam://\"]")
          ? "eligible"
          : "",
        /completed this quest/i.test(document_.body.textContent)
          ? "complete"
          : "",
      ].join(":"),
    waitForReady: waitForSteamQuestDetailDocument,
    ...(onPersist && { onPersist }),
  });
}

export async function applySteamFreeToPlayResolution(
  next: SiteState,
): Promise<void> {
  await resolveSiteStateSteamFreeToPlay(next);
  const cap = steamQuestsCapFromRows(next.steamQuests?.quests ?? []);
  if (cap) {
    next.caps.steamQuests = cap;
  }
}

export function emptySiteState(): SiteState {
  return {
    caps: { ...DEFAULT_CAPS },
    gameVault: [],
  };
}

/**
Treat unknown as still available (optimistic for planning).
*/
export function isActivityAvailable(
  caps: ActivityCapState,
  key: ActivityKey,
): boolean {
  return caps[key] !== "capped";
}

/**
True when the user still needs to claim/complete this activity soon.
Weekly activities default to pending when status is unknown — except Discord
Poll, which is often absent from Control Center markup (use ARP Log instead).
*/
export function isActivityPending(
  caps: ActivityCapState,
  key: ActivityKey,
): boolean {
  const status = caps[key];
  return (
    status === "available" ||
    (status !== "capped" &&
      (
        ["steamQuests", "dailyQuests", "steamCommunityEvent"] as ActivityKey[]
      ).includes(key))
  );
}

export type {
  ActivityKey,
  ActivityCapState,
  CapStatus,
  SiteState,
} from "./types";
export type { WatchTwitchProgress } from "./caps";
export {
  scrapeWatchTwitchProgressFromDocument,
  twitchWatchRemainingMs,
  hasVotedCurrentDiscordPoll,
  applyArpLogActivityCaps,
  scrapeControlCenterCapsFromDocument,
  scrapeControlCenterCaps,
  isControlCenterActivityReady,
  isControlCenterDocumentReady,
  waitForControlCenterDocument,
} from "./caps";
export { utcDateString } from "./shared";
export type {
  DailyQuestKind,
  DailyQuestRow,
  DailyQuestsState,
} from "./dailyQuests";
export {
  applyDailyQuestsFromDocument,
  dailyQuestsCapFromRows,
  remainingDailyQuestRows,
  scrapeDailyQuestRowsFromDocument,
} from "./dailyQuests";
export type {
  SteamPlayEligibility,
  SteamQuestRow,
  SteamQuestsState,
} from "./steamQuests";
export {
  isChooseYourOwnGameQuest,
  scrapeSteamQuestRowsFromDocument,
  steamQuestsCapFromRows,
  remainingSteamQuestRows,
  remainingSteamQuestRewards,
  scrapedRemainingSteamQuestRewards,
  STEAM_QUEST_ELIGIBILITY_RECHECK_MS,
  isSteamQuestEligibilityCheckStale,
  shouldFetchSteamQuestEligibility,
  requiresSteamQuestEligibilityFetch,
  mergeSteamQuestRows,
  scrapeSteamPlayEligibilityFromDocument,
  hasSteamPlayEligibilitySignal,
  waitForSteamQuestDetailDocument,
  applySteamQuestsFromDocument,
  applySteamQuestDetailFromDocument,
} from "./steamQuests";
export type {
  CommunityEventMilestone,
  CommunityEventState,
  CommunityHoursSample,
  CommunityEventMilestoneGate,
  CommunityEventPendingBreakdown,
  CommunityHoursSampleSource,
  CommunityUnlockEstimate,
  ReachableCommunityUnlock,
  WaitingCommunityArpDescription,
} from "./communityEvent";
export {
  canEarnCommunityEventArp,
  scrapeLiveCommunityEventBanner,
  adoptLiveCommunityEventBanner,
  isCommunityEventMilestonePending,
  isCommunityEventNonArpMilestone,
  isCommunityEventNonArpMilestonePending,
  isCommunityGateMet,
  isPersonalHoursMet,
  computePendingCommunityEventArp,
  breakDownCommunityEventPending,
  describeCommunityEventPending,
  describeCommunityEventPendingParts,
  isNonArpRewardLabel,
  COMMUNITY_HOURS_REMOTE_SAMPLE_MIN_MS,
  markCommunityEventEnded,
  appendCommunityHoursSample,
  mergeCommunityEventScrape,
  upsertCommunityEventMilestoneGates,
  applyCommunityHoursUnlocks,
  applySequentialCommunityAwards,
  nextCommunityUnlockTarget,
  nextWaitingCommunityMilestone,
  waitingCommunityMilestones,
  nextLockedCommunityArpMilestone,
  lockedCommunityArpMilestones,
  nextReachableCommunityUnlock,
  formatCommunityEventArp,
  describeWaitingCommunityArp,
  describeWaitingCommunityArpLine,
  estimateCommunityUnlockAt,
  estimateNextCommunityUnlock,
  formatCommunityEta,
  describeWaitingCommunityProgress,
  computeAwardedCommunityEventArp,
  isCommunityEventRewardAction,
  sumCommunityEventRewardsFromArpLog,
  reconcileCommunityEventWithArpLog,
  parseCommunityEventPersonalHours,
  parseCommunityEventProgress,
  scrapeCommunityEventFromDocument,
  scrapeCommunityEvent,
  isCommunityEventDocumentReady,
  communityEventSignature,
  waitForCommunityEventDocument,
  communityEventPersonalNeedMs,
  communityEventNonArpPersonalNeedMs,
  communityEventPlayStartByMs,
  communityEventClaimableArpInWearWindow,
  resolveCommunityEventPlayPlan,
} from "./communityEvent";
export type { CommunityEventPlayPlan } from "./communityEvent";
export type { GameVaultItem } from "./gameVault";
export {
  vaultPayArp,
  vaultGamePayArp,
  canAffordVaultPrice,
  isAffordableVaultOffer,
  hasPostedListPriceVaultGames,
  canAffordAnyVaultOffer,
  isClaimableVaultGame,
  isVaultItemPurchasable,
  hasUsedMonthlyVaultClaim,
  isGameVaultStockOpen,
  isGameVaultDiscountWindow,
  isGameVaultCurrentlyOpen,
  GAME_VAULT_EQUIP_BUFFER_MS,
  gameVaultCycleId,
  gameVaultOpensAtMs,
  willMissDiscountEquipBeforeOpen,
  gameVaultCatalogPrice,
  scrapeGameVaultTimerMsFromDocument,
  scrapeGameVaultFromDocument,
  isGameVaultMonthlyClaimUsedFromDocument,
  isGameVaultDocumentReady,
  waitForGameVaultDocument,
  isGameVaultClaimedThisCycle,
  scrapeGameVault,
  scrapeUserArpTierFromDocument,
  applyGameVaultDocument,
} from "./gameVault";
export type { MarketplaceFragmentOffer } from "./marketplaceFragments";
export {
  isPostedListPriceFragment,
  isExpiringFragmentOffer,
  fragmentOfferEndsAtMs,
  isAffordableFragmentOffer,
  expiringFragmentOffers,
  primaryExpiringFragmentOffer,
  marketplaceFragmentsCatalogPrice,
  parseMarketplaceTimerEndDate,
  scrapeMarketplaceFragmentsFromDocument,
  scrapeMarketplaceFragments,
  isMarketplaceFragmentsPath,
  hasMarketplaceFragmentPurchaseAttributes,
  hasMarketplaceFragmentPurchaseSignal,
  isMarketplaceFragmentsDocumentReady,
  waitForMarketplaceFragmentsDocument,
  applyMarketplaceFragmentsDocument,
} from "./marketplaceFragments";
export type { BattlePassReadyClaim, BattlePassState } from "./battlePass";
export {
  scrapeBattlePassFromDocument,
  parseBattlePassCountdownMs,
  battlePassRemainingMs,
  battlePassControlCenterPath,
  battlePassPathFromDocument,
  newerBattlePassPath,
  discoverBattlePassPath,
  isPublicBattlePassSeasonPage,
  mergeBattlePassScrape,
  mergeBattlePassLiveScrape,
  applyBattlePassEndFromDocument,
  applyBattlePassStartHintFromDocument,
  battlePassClaimableArp,
  battlePassLockedArpBoosts,
  battlePassReadyNonArp,
  shouldShowBattlePassClaimAll,
  shouldSkipArpInBattlePassClaimAll,
  battlePassClaimButtonLabel,
  scrapeBattlePass,
  isBattlePassDocumentReady,
  isBattlePassLiveScrapeSettled,
  isBattlePassVisitNewerThanScrape,
  markBattlePassPageVisit,
  peekBattlePassPageVisitAt,
  waitForBattlePassDocument,
  waitForBattlePassClaimButtons,
  listBattlePassClaimButtons,
  claimAllBattlePassRewards,
  startBattlePassEnrollment,
  hasBattlePassStartUi,
  stashBattlePassLiveScrape,
  takeBattlePassLiveScrape,
  clearBattlePassLiveScrape,
} from "./battlePass";
export type { ArpLogEntry, ArpLogState } from "./arpLog";
export {
  scrapeRedeemableArpFromDocument,
  applyRedeemableArpFromDocument,
  scrapeArpLogFromDocument,
  mergeArpLogScrape,
  isArpLogDocumentReady,
  arpLogSignature,
  waitForArpLogDocument,
} from "./arpLog";

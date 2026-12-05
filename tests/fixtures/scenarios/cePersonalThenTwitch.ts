import type { SiteState } from '../../../src/artifacts/siteState/types';
import { baselineScenario } from './baseline';
import { isoAt } from './shared';

/**
Community gate already met; personal grind (~4h) still open on a large ARP
lump. Day 0 Twitch is capped so single-wear flats look better via tomorrow's
Twitch — known-horizon play keeps All-ARP% for the CE claim, then swaps.
Later days reopen Twitch so the sim can wear flats after the lump.
*/
export const CE_PERSONAL_THEN_TWITCH_ARP = 125;
export const CE_PERSONAL_START_HOURS = 5;
export const CE_PERSONAL_NEED_HOURS = 9;

export function cePersonalThenTwitchScenario(
  dayOffset: number,
  nowMs: number,
): SiteState {
  const base = baselineScenario(dayOffset, nowMs);
  const communityHours = 90_000;
  const milestones = [
    {
      index: 8,
      personalHoursRequired: CE_PERSONAL_NEED_HOURS,
      communityHoursRequired: 80_000,
      arpReward: CE_PERSONAL_THEN_TWITCH_ARP,
      rewardLabel: `${String(CE_PERSONAL_THEN_TWITCH_ARP)} ARP`,
      isCommunityUnlocked: true,
      isAwarded: false,
    },
  ];
  const twitchCappedToday = dayOffset === 0;
  return {
    ...base,
    caps: {
      ...base.caps,
      watchTwitch: twitchCappedToday ? 'capped' : base.caps.watchTwitch,
      timeOnSite: twitchCappedToday ? 'capped' : base.caps.timeOnSite,
      dailyCalendar: twitchCappedToday ? 'capped' : base.caps.dailyCalendar,
      dailyQuests: twitchCappedToday ? 'capped' : base.caps.dailyQuests,
      steamCommunityEvent: 'available',
      steamQuests: 'capped',
    },
    watchTwitch: {
      scrapedAt: isoAt(nowMs),
      baseArp: 0,
      bonusArp: 0,
      timeWatched: 0,
      isUnderCap: !twitchCappedToday,
      capArp: 15,
      remainingMs: twitchCappedToday ? 0 : 15 * 60_000,
    },
    communityEvent: {
      scrapedAt: isoAt(nowMs),
      url: '/steam/community-event/test',
      title: 'Test Community Event',
      isLive: true,
      personalHours: CE_PERSONAL_START_HOURS,
      communityHours,
      communityHoursCap: 150_000,
      communityHoursSamples: [
        {
          at: isoAt(nowMs - 3_600_000),
          hours: communityHours - 100,
        },
        { at: isoAt(nowMs), hours: communityHours },
      ],
      communityHoursSource: 'asce',
      milestones,
      pendingArp: CE_PERSONAL_THEN_TWITCH_ARP,
      awardedArp: 0,
      playEligibility: 'eligible',
    },
  };
}

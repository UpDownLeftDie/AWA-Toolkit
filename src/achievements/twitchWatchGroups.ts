import {
  ACHIEVEMENTS,
  type AchievementCategory,
} from './data';
import type { AchievementSnapshot } from './scraper';

/**
Hive / Nexus watch-hour ladders map 1:1 onto quests stream sections.
*/
export type TwitchAchievementStreamGroup = 'hive' | 'nexus';

const CATEGORY_TO_GROUP: Record<
  'twitchHive' | 'twitchNexus',
  TwitchAchievementStreamGroup
> = {
  twitchHive: 'hive',
  twitchNexus: 'nexus',
};

/**
True when the scrape positively marked at least one achievement in the
category as unearned. Missing keys are unknown — not assumed incomplete.
*/
function hasCategoryKnownUnearned(
  snapshot: AchievementSnapshot,
  category: AchievementCategory,
): boolean {
  return ACHIEVEMENTS.some(
    (achievement) =>
      achievement.category === category &&
      snapshot.items[achievement.id]?.isEarned === false,
  );
}

/**
Stream groups (Hive / Nexus) whose Twitch watch-hour achievements are still
known-unearned. Empty when there is no snapshot or nothing is incomplete.
*/
export function unearnedTwitchAchievementGroups(
  snapshot: AchievementSnapshot | undefined,
): ReadonlySet<TwitchAchievementStreamGroup> {
  const groups = new Set<TwitchAchievementStreamGroup>();
  if (!snapshot) {
    return groups;
  }
  for (const [category, group] of Object.entries(CATEGORY_TO_GROUP) as [
    keyof typeof CATEGORY_TO_GROUP,
    TwitchAchievementStreamGroup,
  ][]) {
    if (hasCategoryKnownUnearned(snapshot, category)) {
      groups.add(group);
    }
  }
  return groups;
}

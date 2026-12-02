import {
  canEarnCommunityEventArp,
  communityEventClaimableArpInWearWindow,
} from '../siteState';
import { COOLDOWN_MS } from '../settings';
import type { ActivityModule, OpportunitiesInput, Opportunity } from './types';

/**
Community Event ARP that this wear window will still be wearing when it grants.

Delegates to `communityEventClaimableArpInWearWindow`: personal grind is
assumed to start at equip time, so dual-gate milestones count when the
claim (`max(personalReady, communityEta)`) lands in `[waitMs, waitMs+horizon]`.
*/
function communityEventArp(input: OpportunitiesInput): number {
  const { state, waitMs, horizonMs = COOLDOWN_MS, nowMs } = input;
  const event = state.communityEvent;
  if (!event?.isLive || !canEarnCommunityEventArp(event)) {
    return 0;
  }
  return communityEventClaimableArpInWearWindow(
    event,
    waitMs,
    horizonMs,
    nowMs,
  );
}

export const steamCommunityEvent: ActivityModule = {
  key: 'steamCommunityEvent',
  cadence: 'event',
  completion: 'autoClaim',

  isDue(state) {
    const event = state.communityEvent;
    return Boolean(event?.isLive && canEarnCommunityEventArp(event));
  },

  opportunities(input) {
    const freq = input.frequency ?? 1;
    const arp = communityEventArp(input);
    if (arp <= 0) {
      return [];
    }
    return [
      {
        baseArp: arp * freq,
        availableFromMs: 0,
        breakdownKey: 'steamCommunityEvent',
      } satisfies Opportunity,
    ];
  },
};

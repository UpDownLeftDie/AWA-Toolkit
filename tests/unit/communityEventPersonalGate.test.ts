import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  breakDownCommunityEventPending,
  isCommunityEventDocumentReady,
  mergeCommunityEventScrape,
  reconcileCommunityEventWithArpLog,
  scrapeCommunityEventFromDocument,
  type CommunityEventState,
} from '../../src/artifacts/siteState/communityEvent';
import type { ArpLogState } from '../../src/artifacts/siteState/arpLog';
import { isoAt, utcAt } from '../fixtures/scenarios/shared';

const NOW = utcAt(2026, 12, 2, 9, 0);

class FakeElement {
  tag = 'div';

  className = '';

  attrs: Record<string, string> = {};

  text = '';

  children: FakeElement[] = [];

  parent: FakeElement | undefined;

  private descendantsMatching(selector: string): FakeElement[] {
    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      for (const child of node.children) {
        if (child.matchesSimple(selector)) {
          found.push(child);
        }
        walk(child);
      }
    };
    walk(this);
    return found;
  }

  private matchesSimple(selector: string): boolean {
    const tag = /^[a-z][\w-]*/.exec(selector)?.[0];
    if (tag && this.tag !== tag) {
      return false;
    }
    const classes = selector
      .matchAll(/\.([\w-]+)/g)
      .map((match) => match[1])
      .toArray();
    const own = new Set(this.className.split(/\s+/).filter(Boolean));
    if (classes.some((className) => !className || !own.has(className))) {
      return false;
    }
    const id = /#([\w-]+)/.exec(selector)?.[1];
    if (id && this.attrs.id !== id) {
      return false;
    }
    return true;
  }

  private elementsMatching(selector: string): FakeElement[] {
    const found: FakeElement[] = [];
    for (const alternative of selector.split(',')) {
      const steps = alternative.trim().split(/\s+/).filter(Boolean);
      let layer: FakeElement[] = [this];
      for (const step of steps) {
        layer = layer.flatMap((node) => node.descendantsMatching(step));
      }
      found.push(...layer);
    }
    return found;
  }

  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join('');
  }

  getAttribute(name: string): string | undefined {
    return name === 'class' ? this.className : (this.attrs[name] ?? undefined);
  }

  matches(selector: string): boolean {
    return selector.split(',').some((part) => this.matchesSimple(part.trim()));
  }

  querySelector(selector: string): FakeElement | undefined {
    return this.elementsMatching(selector)[0];
  }

  querySelectorAll(selector: string): FakeElement[] {
    return this.elementsMatching(selector);
  }
}

function element(
  tag: string,
  className: string,
  options: {
    attrs?: Record<string, string>;
    text?: string;
    children?: FakeElement[];
  } = {},
): FakeElement {
  const node = new FakeElement();
  node.tag = tag;
  node.className = className;
  node.attrs = { ...options.attrs };
  node.text = options.text ?? '';
  for (const child of options.children ?? []) {
    child.parent = node;
    node.children.push(child);
  }
  return node;
}

function asDocument(root: FakeElement, bodyText?: string): Document {
  return {
    body: { textContent: bodyText ?? root.textContent },
    title: 'Steam Community Event - Infinity Nikki | Alienware Arena',
    querySelector: (selector: string) =>
      (root.matches(selector) ? root : root.querySelector(selector)) ??
      undefined,
    querySelectorAll: (selector: string) => [
      ...(root.matches(selector) ? [root] : []),
      ...root.querySelectorAll(selector),
    ],
  } as unknown as Document;
}

beforeAll(() => {
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('document', {
    querySelector: () => {},
    querySelectorAll: () => [],
  });
});

describe('Community Event personal gate scrape', () => {
  it('is ready once carousel cells and personal hours are present', () => {
    const empty = asDocument(element('div', '', { text: 'loading' }));
    expect(isCommunityEventDocumentReady(empty)).toBe(false);

    const ready = asDocument(
      element('div', '', {
        children: [
          element('div', 'carousel-cell', { text: 'Milestone 1' }),
          element('span', '', { attrs: { id: 'personal-hours' }, text: '3' }),
        ],
      }),
    );
    expect(isCommunityEventDocumentReady(ready)).toBe(true);
  });

  it('does not treat Community ✓ as Personal complete when labels share a node', () => {
    // Regression: cell-level fa-check inflated personalHours to the padlocked
    // gate, so waitingPersonalArp went to 0 and All-ARP% never scheduled.
    const cell = element('div', 'carousel-cell', {
      children: [
        element('h3', '', { text: '35 ARP ' }),
        element('div', '', { text: 'Milestone 8 ' }),
        element('div', '', {
          text: 'Community: 80000 hour(s) Personal: 8 hour(s) ',
        }),
        element('i', 'fa-check', {}),
        element('i', 'fa-lock', {}),
        element('div', '', { text: 'Community Unlocked Dec 1, 2026' }),
      ],
    });
    const root = element('div', '', {
      children: [
        element('div', 'live-text', { text: 'LIVE' }),
        element('span', '', {
          attrs: { id: 'personal-hours' },
          text: '3',
        }),
        element('strong', '', { text: '86283 of 100000 hour(s)' }),
        cell,
        element('div', 'carousel-cell', {
          children: [
            element('h3', '', { text: '35 ARP ' }),
            element('div', '', { text: 'Milestone 9 ' }),
            element('div', '', {
              text: 'Community: 90000 hour(s) Personal: 9 hour(s) ',
            }),
            element('i', 'fa-lock', {}),
          ],
        }),
      ],
    });

    const scraped = scrapeCommunityEventFromDocument(
      asDocument(root),
      '/steam/community-event/infinity-nikki-community-event-1',
    );
    expect(scraped.personalHours).toBe(3);

    const pending = breakDownCommunityEventPending(scraped);
    expect(pending.waitingPersonalArp).toBe(35);
    expect(pending.waitingCommunityArp).toBe(0);
  });

  it('keeps Personal incomplete when the Personal row has a lock icon', () => {
    const cell = element('div', 'carousel-cell', {
      children: [
        element('h3', '', { text: '35 ARP ' }),
        element('div', '', { text: 'Milestone 8 ' }),
        element('div', '', {
          children: [
            element('div', '', { text: 'Community: 80000 hour(s)' }),
            element('i', 'fa-check', {}),
          ],
        }),
        element('div', '', {
          children: [
            element('div', '', { text: 'Personal: 8 hour(s)' }),
            element('i', 'fa-lock', {}),
          ],
        }),
        element('div', '', { text: ' Community Unlocked Dec 1, 2026' }),
      ],
    });
    const root = element('div', '', {
      children: [
        element('div', 'live-text', { text: 'LIVE' }),
        element('span', '', { attrs: { id: 'personal-hours' }, text: '0' }),
        element('strong', '', { text: '86283 of 100000 hour(s)' }),
        cell,
      ],
    });

    const scraped = scrapeCommunityEventFromDocument(
      asDocument(root),
      '/steam/community-event/infinity-nikki-community-event-1',
    );
    expect(scraped.personalHours).toBe(0);
    expect(breakDownCommunityEventPending(scraped).waitingPersonalArp).toBe(35);
  });

  it('does not invent awards from All-ARP% boosted log ARP on personal-locked gates', () => {
    const event: CommunityEventState = {
      scrapedAt: isoAt(NOW),
      url: '/steam/community-event/infinity-nikki-community-event-1',
      isLive: true,
      personalHours: 0,
      communityHours: 86_283,
      milestones: [
        {
          index: 2,
          personalHoursRequired: 2,
          communityHoursRequired: 20_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
        {
          index: 8,
          personalHoursRequired: 8,
          communityHoursRequired: 80_000,
          arpReward: 35,
          rewardLabel: '35 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
      ],
      pendingArp: 55,
      awardedArp: 0,
    };
    // Boosted leftovers must not mark personal-locked gates awarded, and must
    // not invent community unlocks on later gates.
    const arpLog: ArpLogState = {
      scrapedAt: isoAt(NOW),
      recent: [
        {
          action: 'Steam Community Event Reward',
          arp: 30,
          date: '2026-12-01',
        },
      ],
    };

    const reconciled = reconcileCommunityEventWithArpLog(event, arpLog);
    const pending = breakDownCommunityEventPending(reconciled);
    expect(pending.waitingPersonalArp).toBe(55);
    expect(reconciled.milestones.every((milestone) => !milestone.isAwarded)).toBe(
      true,
    );
  });

  it('recovers waitingPersonalArp from stale inflated personal hours + false awards', () => {
    const previous: CommunityEventState = {
      scrapedAt: isoAt(NOW),
      url: '/steam/community-event/infinity-nikki-community-event-1',
      isLive: true,
      // Old bug: Community ✓ inflated personal hours and marked gates awarded.
      personalHours: 9,
      communityHours: 86_283,
      milestones: [
        {
          index: 2,
          personalHoursRequired: 2,
          communityHoursRequired: 20_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: true,
          isAwarded: true,
        },
        {
          index: 6,
          personalHoursRequired: 6,
          communityHoursRequired: 60_000,
          arpReward: 20,
          rewardLabel: '20 ARP',
          isCommunityUnlocked: true,
          isAwarded: true,
        },
        {
          index: 8,
          personalHoursRequired: 8,
          communityHoursRequired: 80_000,
          arpReward: 35,
          rewardLabel: '35 ARP',
          isCommunityUnlocked: true,
          isAwarded: true,
        },
        {
          index: 9,
          personalHoursRequired: 9,
          communityHoursRequired: 90_000,
          arpReward: 35,
          rewardLabel: '35 ARP',
          isCommunityUnlocked: false,
          isAwarded: false,
        },
      ],
      pendingArp: 35,
      awardedArp: 75,
    };
    const scraped: CommunityEventState = {
      scrapedAt: isoAt(NOW),
      url: previous.url,
      isLive: true,
      personalHours: 3,
      communityHours: 86_283,
      milestones: [
        {
          index: 8,
          personalHoursRequired: 8,
          communityHoursRequired: 80_000,
          arpReward: 35,
          rewardLabel: '35 ARP',
          isCommunityUnlocked: true,
          isAwarded: false,
        },
        {
          index: 9,
          personalHoursRequired: 9,
          communityHoursRequired: 90_000,
          arpReward: 35,
          rewardLabel: '35 ARP',
          isCommunityUnlocked: false,
          isAwarded: false,
        },
      ],
      pendingArp: 35,
      awardedArp: 0,
    };

    const merged = mergeCommunityEventScrape(scraped, previous, {
      source: 'remote',
    });
    const reconciled = reconcileCommunityEventWithArpLog(merged, {
      scrapedAt: isoAt(NOW),
      recent: [
        { action: 'Steam Community Event Reward', arp: 20, date: '2026-11-20' },
      ],
    });

    expect(reconciled.personalHours).toBeLessThanOrEqual(3);
    const pending = breakDownCommunityEventPending(reconciled);
    // 20 (60k) + 35 (80k) still need personal hours; 20k may stay awarded via log.
    expect(pending.waitingPersonalArp).toBeGreaterThanOrEqual(55);
  });
});

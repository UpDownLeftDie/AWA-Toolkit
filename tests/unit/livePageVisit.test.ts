import { afterEach, describe, expect, it, vi } from 'vitest';

import { isSiteStatePage } from '../../src/artifacts/ui/gather';
import {
  applySteamQuestDetailFromDocument,
  emptySiteState,
  hasMarketplaceFragmentPurchaseAttributes,
  isGameVaultDocumentReady,
} from '../../src/artifacts/siteState';

afterEach(() => {
  vi.stubGlobal('location', { pathname: '/', search: '' });
});

describe('isSiteStatePage', () => {
  it('includes Steam quest detail, Twitch setup, vault, and marketplace', () => {
    vi.stubGlobal('location', {
      pathname: '/steam/quests/stream-train',
      search: '',
    });
    expect(isSiteStatePage()).toBe(true);

    vi.stubGlobal('location', { pathname: '/steam/questsetup', search: '' });
    expect(isSiteStatePage()).toBe(true);

    vi.stubGlobal('location', {
      pathname: '/marketplace/game-vault',
      search: '',
    });
    expect(isSiteStatePage()).toBe(true);

    vi.stubGlobal('location', {
      pathname: '/marketplace/',
      search: '?type=fragment',
    });
    expect(isSiteStatePage()).toBe(true);
  });
});

describe('vault and marketplace visit readiness', () => {
  it('does not treat an empty vault shell as ready', () => {
    const document_ = {
      body: { textContent: 'Game Vault' },
      querySelector: () => undefined,
      querySelectorAll: () => [],
    } as unknown as Document;
    expect(isGameVaultDocumentReady(document_)).toBe(false);
  });

  it('treats monthly-claim copy as a ready vault page', () => {
    const document_ = {
      body: { textContent: 'You already claimed a game this month' },
      querySelector: () => undefined,
      querySelectorAll: () => [],
    } as unknown as Document;
    expect(isGameVaultDocumentReady(document_)).toBe(true);
  });

  it('waits for data-product-purchased on fragment cards', () => {
    const unpainted = {
      querySelectorAll: () => [
        { dataset: {}, textContent: '10 Fragments 150 ARP' },
      ],
    } as unknown as Document;
    expect(hasMarketplaceFragmentPurchaseAttributes(unpainted)).toBe(false);

    const painted = {
      querySelectorAll: () => [
        {
          dataset: { productPurchased: 'false' },
          textContent: '10 Fragments 150 ARP',
        },
      ],
    } as unknown as Document;
    expect(hasMarketplaceFragmentPurchaseAttributes(painted)).toBe(true);
  });
});

describe('applySteamQuestDetailFromDocument unknown stamp', () => {
  it('does not refresh eligibilityCheckedAt when the page has no ownership signal', () => {
    const checkedAt = '2026-12-15T12:00:00.000Z';
    const next = emptySiteState();
    next.steamQuests = {
      scrapedAt: checkedAt,
      quests: [
        {
          name: 'Stream Train',
          href: '/steam/quests/stream-train',
          rewardArp: 25,
          status: 'incomplete',
          eligibility: 'ineligible',
          isFree: false,
          eligibilityCheckedAt: checkedAt,
        },
      ],
    };
    const document_ = {
      body: { textContent: 'Play Stream Train for 1 hour' },
      querySelector: () => undefined,
      querySelectorAll: () => [],
    } as unknown as Document;

    applySteamQuestDetailFromDocument(
      next,
      document_,
      '/steam/quests/stream-train',
    );

    expect(next.steamQuests?.quests[0]?.eligibility).toBe('ineligible');
    expect(next.steamQuests?.quests[0]?.eligibilityCheckedAt).toBe(checkedAt);
  });

  it('stamps eligibilityCheckedAt when Launch Game is present', () => {
    const checkedAt = '2026-12-15T12:00:00.000Z';
    const next = emptySiteState();
    next.steamQuests = {
      scrapedAt: checkedAt,
      quests: [
        {
          name: 'Stream Train',
          href: '/steam/quests/stream-train',
          rewardArp: 25,
          status: 'incomplete',
          eligibility: 'ineligible',
          isFree: false,
          eligibilityCheckedAt: checkedAt,
        },
      ],
    };
    const launch = {
      textContent: 'Launch Game',
    };
    const document_ = {
      body: { textContent: 'Launch Game' },
      querySelector: (selector: string) =>
        selector.includes('btn-start-quest') || selector.includes('steam://')
          ? undefined
          : undefined,
      querySelectorAll: (selector: string) =>
        selector === 'a, button' ? [launch] : [],
    } as unknown as Document;

    applySteamQuestDetailFromDocument(
      next,
      document_,
      '/steam/quests/stream-train',
    );

    expect(next.steamQuests?.quests[0]?.eligibility).toBe('eligible');
    expect(next.steamQuests?.quests[0]?.eligibilityCheckedAt).not.toBe(
      checkedAt,
    );
  });
});

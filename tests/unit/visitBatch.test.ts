import { describe, expect, it } from 'vitest';

import { isAutomationChainComplete } from '../../src/achievements/scraper';
import {
  appendVisitedPaths,
  esiListingPathForKind,
  itemPathsFromEsiPayload,
  listingPathForKind,
  nextListingPageFromDocument,
  selectBatchPaths,
  VISIT_PATH_HISTORY_CAP,
} from '../../src/achievements/visitBatch';

function listingDoc(
  links: ReadonlyArray<{ href: string; rel?: string }>,
): Document {
  const anchors = links.map((link) => {
    const url = new URL(link.href, 'https://www.alienwarearena.com');
    return {
      href: url.href,
      pathname: url.pathname,
      rel: link.rel ?? '',
    };
  });
  const root = {
    querySelectorAll: () => anchors,
  };
  return {
    documentElement: root,
    querySelectorAll: () => anchors,
  } as unknown as Document;
}

describe('visitBatch helpers', () => {
  it('appendVisitedPaths dedupes and FIFO-caps', () => {
    const first = appendVisitedPaths(undefined, ['/a', '/b', '/a']);
    expect(first).toEqual(['/a', '/b']);
    const many = Array.from({ length: VISIT_PATH_HISTORY_CAP + 5 }, (_, i) =>
      `/p/${String(i)}`,
    );
    const capped = appendVisitedPaths([], many);
    expect(capped).toHaveLength(VISIT_PATH_HISTORY_CAP);
    expect(capped[0]).toBe('/p/5');
    expect(capped.at(-1)).toBe(`/p/${String(VISIT_PATH_HISTORY_CAP + 4)}`);
  });

  it('listingPathForKind adds ?page= for page > 1', () => {
    expect(listingPathForKind('watch', 1)).toBe('/ucf/Video');
    expect(listingPathForKind('watch', 3)).toBe('/ucf/Video?page=3');
    expect(listingPathForKind('read', 2)).toBe('/ucf/News?page=2');
  });

  it('esiListingPathForKind matches AWA featured-tile-data URLs', () => {
    expect(esiListingPathForKind('watch', 1)).toBe(
      '/esi/featured-tile-data/Video',
    );
    expect(esiListingPathForKind('watch', 2)).toBe(
      '/esi/featured-tile-data/Video/2',
    );
    expect(esiListingPathForKind('read', 3)).toBe(
      '/esi/featured-tile-data/News/3',
    );
  });

  it('itemPathsFromEsiPayload skips visited urls', () => {
    const payload = {
      data: [
        { url: '/ucf/show/1/boards/x/Video/one' },
        { url: '/ucf/show/2/boards/x/Video/two' },
        { url: 'https://na.alienwarearena.com/ucf/show/3/boards/x/Video/three' },
      ],
    };
    const { paths, pageItemCount } = itemPathsFromEsiPayload(
      payload,
      new Set(['/ucf/show/1/boards/x/Video/one']),
      10,
    );
    expect(pageItemCount).toBe(3);
    expect(paths).toEqual([
      '/ucf/show/2/boards/x/Video/two',
      '/ucf/show/3/boards/x/Video/three',
    ]);
  });

  it('selectBatchPaths skips listing and already-visited items', () => {
    const document_ = listingDoc([
      { href: '/ucf/Video' },
      { href: '/ucf/show/1' },
      { href: '/ucf/show/2' },
      { href: '/ucf/show/3' },
    ]);
    const paths = selectBatchPaths(
      document_,
      'watch',
      ['/ucf/show/1'],
      10,
    );
    expect(paths).toEqual(['/ucf/show/2', '/ucf/show/3']);
  });

  it('nextListingPageFromDocument prefers the nearest higher page', () => {
    const document_ = listingDoc([
      { href: '/ucf/News?page=1' },
      { href: '/ucf/News?page=3' },
      { href: '/ucf/News?page=2' },
      { href: '/ucf/News?page=2', rel: 'next' },
    ]);
    expect(nextListingPageFromDocument(document_, 'read', 1)).toBe(2);
  });

  it('nextListingPageFromDocument uses rel=next without page param', () => {
    const document_ = listingDoc([{ href: '/ucf/Video', rel: 'next' }]);
    expect(nextListingPageFromDocument(document_, 'watch', 4)).toBe(5);
  });
});

describe('isAutomationChainComplete', () => {
  it('is complete when the highest rank is earned', () => {
    const snapshot = {
      scrapedAt: new Date().toISOString(),
      username: 't',
      earnedCount: 3,
      totalCount: 10,
      items: {
        'read-1000-news-articles': {
          id: 'read-1000-news-articles',
          title: 'Read 1000 News Articles',
          isEarned: true,
        },
      },
    };
    expect(isAutomationChainComplete(snapshot, 'readArticles')).toBe(true);
    expect(isAutomationChainComplete(snapshot, 'watchVideos')).toBe(false);
  });
});


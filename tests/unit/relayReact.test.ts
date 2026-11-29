import { describe, expect, it, vi } from 'vitest';

import {
  appendReactedPostIds,
  buildRelayReactionBody,
  createRelayReaction,
  highestRelayReactThreshold,
  RELAY_REACT_CREATE_PATH,
  RELAY_REACT_EMOJI,
  RELAY_REACT_TAG,
  relayReactFeedPath,
  scrapeRelayFeedReactionPostIds,
} from '../../src/achievements/relayReact';

function mockFeedDocument(ids: Array<string | number>): Document {
  const buttons = ids.map((id) => ({
    getAttribute: (name: string) =>
      name === 'data-post-id' ? String(id) : null,
  }));
  return {
    querySelectorAll: (selector: string) => {
      if (String(selector).includes('pick-emoji')) {
        return buttons;
      }
      return [];
    },
  } as unknown as Document;
}

describe('relayReactFeedPath', () => {
  it('uses my-feed?tag=7 for page 1 and /all/{n} after', () => {
    expect(relayReactFeedPath(1)).toBe(`/relay/my-feed?tag=${RELAY_REACT_TAG}`);
    expect(relayReactFeedPath(0)).toBe(`/relay/my-feed?tag=${RELAY_REACT_TAG}`);
    expect(relayReactFeedPath(2)).toBe(
      `/relay/my-feed/all/2?tag=${RELAY_REACT_TAG}`,
    );
    expect(relayReactFeedPath(3.9)).toBe(
      `/relay/my-feed/all/3?tag=${RELAY_REACT_TAG}`,
    );
  });
});

describe('scrapeRelayFeedReactionPostIds', () => {
  it('collects unique numeric pick-emoji ids and skips UUIDs', () => {
    expect(
      scrapeRelayFeedReactionPostIds(
        mockFeedDocument([
          31516,
          '31516',
          'ba836b84-1b46-4755-b34f-18bbbda827ca',
          31514,
        ]),
      ),
    ).toEqual([31516, 31514]);
  });

  it('falls back to data-content-id when pick-emoji is missing', () => {
    const document_ = {
      querySelectorAll: (selector: string) => {
        if (String(selector).includes('pick-emoji')) {
          return [];
        }
        if (String(selector).includes('data-content-type')) {
          return [
            {
              getAttribute: (name: string) =>
                name === 'data-content-id' ? '31419' : null,
            },
            {
              getAttribute: (name: string) =>
                name === 'data-content-id' ? 'not-a-number' : null,
            },
          ];
        }
        return [];
      },
    } as unknown as Document;
    expect(scrapeRelayFeedReactionPostIds(document_)).toEqual([31419]);
  });
});

describe('buildRelayReactionBody', () => {
  it('matches the site thumbs-up payload', () => {
    expect(JSON.parse(buildRelayReactionBody(31509))).toEqual({
      postId: 31509,
      emoji: RELAY_REACT_EMOJI,
      isLink: 1,
      custom: true,
    });
  });
});

describe('createRelayReaction', () => {
  it('POSTs with Content-Type json and returns ok on 200', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    await expect(createRelayReaction(31509, fetchImpl)).resolves.toBe('ok');
    expect(fetchImpl).toHaveBeenCalledWith(
      RELAY_REACT_CREATE_PATH,
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: buildRelayReactionBody(31509),
        headers: expect.objectContaining({
          'Content-Type': 'json',
          'X-Requested-With': 'XMLHttpRequest',
        }),
      }),
    );
  });

  it('maps 4xx to skip and 429 to rateLimited', async () => {
    await expect(
      createRelayReaction(
        1,
        vi.fn(async () => new Response('dup', { status: 400 })),
      ),
    ).resolves.toBe('skip');
    await expect(
      createRelayReaction(
        1,
        vi.fn(async () => new Response('slow', { status: 429 })),
      ),
    ).resolves.toBe('rateLimited');
    await expect(
      createRelayReaction(
        1,
        vi.fn(async () => new Response('err', { status: 500 })),
      ),
    ).resolves.toBe('error');
  });
});

describe('appendReactedPostIds', () => {
  it('dedupes and caps FIFO history', () => {
    expect(appendReactedPostIds(['1', '2'], [2, 3])).toEqual(['1', '2', '3']);
    const many = Array.from({ length: 5 }, (_, index) => index + 1);
    expect(appendReactedPostIds(['a'], many, 3)).toEqual(['3', '4', '5']);
  });
});

describe('highestRelayReactThreshold', () => {
  it('is 100 today', () => {
    expect(highestRelayReactThreshold()).toBe(100);
  });
});

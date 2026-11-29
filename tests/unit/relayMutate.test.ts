import { describe, expect, it, vi } from 'vitest';

import {
  buildRelayCreateFormData,
  deleteRelayPostAndVerify,
  parseDeleteToken,
  parseRelayPostIdFromHtml,
  parseRelayPostIdFromUrl,
  doesRelayPostExistInDocument,
  parseRelayPostIdFromCreateResponse,
  RelayCreateRateLimitedError,
  relayPostContentForNumber,
  scrapeRelayCreateForm,
  createRelayPost,
} from '../../src/achievements/relayMutate';

const POST_ID = 'c195a3bb-0675-4270-8680-4d5dc28c81cf';

function mockCreateFormDocument(): Document {
  return {
    querySelector: (selector: string) => {
      if (!String(selector).includes('relay/posts/create')) {
        return null;
      }
      return {
        getAttribute: (name: string) =>
          name === 'action' ? '/relay/posts/create' : null,
        querySelector: (inner: string) => {
          if (String(inner).includes('post[_token]')) {
            return { value: 'csrf-token-abc' };
          }
          if (String(inner).includes('post[tag]')) {
            return { value: '6' };
          }
          return null;
        },
      };
    },
  } as unknown as Document;
}

describe('scrapeRelayCreateForm', () => {
  it('reads action, token, and tag from the create form', () => {
    expect(scrapeRelayCreateForm(mockCreateFormDocument())).toEqual({
      action: '/relay/posts/create',
      token: 'csrf-token-abc',
      tag: '6',
    });
  });
});

describe('parseRelayPostId', () => {
  it('parses uuid from relay URLs', () => {
    expect(
      parseRelayPostIdFromUrl(
        `https://na.alienwarearena.com/relay/${POST_ID}`,
      ),
    ).toBe(POST_ID);
  });

  it('parses uuid from HTML bodies', () => {
    expect(
      parseRelayPostIdFromHtml(
        `<a href="/relay/${POST_ID}">view</a>`,
      ),
    ).toBe(POST_ID);
  });
});

describe('buildRelayCreateFormData', () => {
  it('includes required post fields', () => {
    const body = buildRelayCreateFormData(
      {
        action: '/relay/posts/create',
        token: 'tok',
        tag: '6',
      },
      relayPostContentForNumber(11),
    );
    expect(body.get('post[content]')).toBe('Relay post #11');
    expect(body.get('post[tag]')).toBe('6');
    expect(body.get('post[_token]')).toBe('tok');
    expect(body.get('post[announcementTitle]')).toBe('');
    expect(body.get('post[embedUrl]')).toBe('');
  });
});

describe('relayPostContentForNumber', () => {
  it('labels the 1-based credited post number', () => {
    expect(relayPostContentForNumber(1)).toBe('Relay post #1');
    expect(relayPostContentForNumber(50)).toBe('Relay post #50');
  });
});

describe('createRelayPost rate limit', () => {
  it('throws RelayCreateRateLimitedError when create bounces to my-feed', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      url: 'https://na.alienwarearena.com/relay/my-feed',
      headers: { get: () => null },
      text: async () => '<html>Error!</html>',
    })) as unknown as typeof fetch;

    await expect(
      createRelayPost(
        { action: '/relay/posts/create', token: 'tok', tag: '6' },
        'Relay post #12',
        fetchImpl,
      ),
    ).rejects.toBeInstanceOf(RelayCreateRateLimitedError);
  });
});

describe('parseDeleteToken', () => {
  it('reads _token from JSON objects', () => {
    expect(parseDeleteToken({ _token: 'delete-csrf' })).toBe('delete-csrf');
    expect(parseDeleteToken({ token: 'alt' })).toBe('alt');
  });

  it('reads _token from JSON strings and HTML inputs', () => {
    expect(parseDeleteToken('{"_token":"from-json"}')).toBe('from-json');
    expect(
      parseDeleteToken(
        '<input type="hidden" name="_token" value="from-html"/>',
      ),
    ).toBe('from-html');
  });
});

describe('doesRelayPostExistInDocument', () => {
  it('detects data-post-id and href matches', () => {
    const document_ = {
      querySelectorAll: () =>
        [
          {
            getAttribute: (name: string) =>
              name === 'data-post-id' ? POST_ID : null,
          },
        ] as unknown as NodeListOf<Element>,
      body: { textContent: '' },
    } as unknown as Document;
    expect(doesRelayPostExistInDocument(document_, POST_ID)).toBe(true);
  });

  it('returns false when the post is absent', () => {
    const document_ = {
      querySelectorAll: () => [] as unknown as NodeListOf<Element>,
      body: { textContent: 'nothing here' },
    } as unknown as Document;
    expect(doesRelayPostExistInDocument(document_, POST_ID)).toBe(false);
  });
});

describe('parseRelayPostIdFromCreateResponse', () => {
  it('prefers Location / post URL over feed HTML uuids', () => {
    expect(
      parseRelayPostIdFromCreateResponse({
        url: 'https://na.alienwarearena.com/relay/my-feed',
        html: `<a href="/relay/${POST_ID}">old</a>`,
      }),
    ).toBeUndefined();
    expect(
      parseRelayPostIdFromCreateResponse({
        url: 'https://na.alienwarearena.com/relay/posts/create',
        html: '',
        locationHeader: `/relay/${POST_ID}`,
      }),
    ).toBe(POST_ID);
  });
});

describe('deleteRelayPostAndVerify', () => {
  it('treats already-gone posts as success without posting delete', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 404,
      url: 'https://na.alienwarearena.com/relay/missing',
      text: async () => '',
      headers: { get: () => null },
    })) as unknown as typeof fetch;

    const result = await deleteRelayPostAndVerify(POST_ID, {
      fetchImpl,
      delayMs: 0,
      delay: async () => undefined,
    });
    expect(result).toEqual({ isGone: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('still attempts delete when shouldForceDelete even if the post 404s', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('delete-token')) {
        return {
          ok: true,
          status: 200,
          url,
          text: async () => JSON.stringify({ _token: 'del-tok' }),
          headers: { get: () => null },
        };
      }
      if (url.includes('/relay/posts/delete/')) {
        return {
          ok: true,
          status: 200,
          url,
          text: async () => '',
          headers: { get: () => null },
        };
      }
      return {
        ok: false,
        status: 404,
        url: 'https://na.alienwarearena.com/relay/missing',
        text: async () => '',
        headers: { get: () => null },
      };
    }) as unknown as typeof fetch;

    const result = await deleteRelayPostAndVerify(POST_ID, {
      fetchImpl,
      delayMs: 0,
      delay: async () => undefined,
      shouldForceDelete: true,
    });
    expect(result).toEqual({ isGone: true });
    expect(
      (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls.some(
        (call) => String(call[0]).includes('delete-token'),
      ),
    ).toBe(true);
  });

  it('returns stuck when the post still exists after delete', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = { get: () => null };
      if (url.includes('delete-token')) {
        return {
          ok: true,
          status: 200,
          url,
          headers,
          text: async () => JSON.stringify({ _token: 'del-tok' }),
        };
      }
      if (url.includes('/relay/posts/delete/')) {
        expect(init?.method).toBe('POST');
        return {
          ok: true,
          status: 200,
          url,
          headers,
          text: async () => '',
        };
      }
      // Post page still present
      return {
        ok: true,
        status: 200,
        url: `https://na.alienwarearena.com/relay/${POST_ID}`,
        headers,
        text: async () =>
          `<div class="relay__post-card" data-post-id="${POST_ID}"></div>`,
      };
    }) as unknown as typeof fetch;

    const result = await deleteRelayPostAndVerify(POST_ID, {
      fetchImpl,
      delayMs: 0,
      delay: async () => undefined,
    });
    expect(result).toEqual({ isGone: false });
  });

  it('returns gone when verify finds the post removed', async () => {
    let postChecks = 0;
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const headers = { get: () => null };
      if (url.includes('delete-token')) {
        return {
          ok: true,
          status: 200,
          url,
          headers,
          text: async () => JSON.stringify({ _token: 'del-tok' }),
        };
      }
      if (url.includes('/relay/posts/delete/')) {
        return {
          ok: true,
          status: 200,
          url,
          headers,
          text: async () => '',
        };
      }
      postChecks += 1;
      if (postChecks === 1) {
        return {
          ok: true,
          status: 200,
          url: `https://na.alienwarearena.com/relay/${POST_ID}`,
          headers,
          text: async () =>
            `<div data-post-id="${POST_ID}">still here</div>`,
        };
      }
      return {
        ok: false,
        status: 404,
        url: 'https://na.alienwarearena.com/',
        headers,
        text: async () => '',
      };
    }) as unknown as typeof fetch;

    const result = await deleteRelayPostAndVerify(POST_ID, {
      fetchImpl,
      delayMs: 0,
      delay: async () => undefined,
    });
    expect(result).toEqual({ isGone: true });
  });
});

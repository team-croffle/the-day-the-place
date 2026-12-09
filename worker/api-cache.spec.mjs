import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  EDGE_CACHE_SECONDS,
  canStore,
  canonicalUrl,
  edgeCacheControl,
  handleApi,
  isCacheablePath,
} from './api-cache.mjs';
import worker from './index.mjs';

function memoryCache() {
  const store = new Map();
  return {
    async match(request) {
      const found = store.get(request.url);
      return found ? found.clone() : undefined;
    },
    async put(request, response) {
      store.set(request.url, response);
    },
  };
}

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('허용한 공개 GET만 담는다', () => {
  it('지도, 검색, 특별전, 장소 상세, 소장품 그림만 담는다', () => {
    const allowed = [
      '/api/places/map',
      '/api/places/search',
      '/api/exhibitions',
      '/api/exhibitions/ex-1',
      '/api/places/tour/129703',
      '/api/places/heritage/55',
      '/api/places/relics/9/image',
      '/api/places/tour/129703/relics/9/image',
    ];
    for (const path of allowed) {
      assert.equal(isCacheablePath(path), true, path);
    }
  });

  it('후기, 관심 요약, 소장품 목록과 상세는 빼 둔다', () => {
    const blocked = [
      '/api/reviews',
      '/api/reviews/mine',
      '/api/favorites/summary',
      '/api/favorites',
      '/api/places/relics',
      '/api/places/tour/129703/relics',
      '/api/places/tour/129703/relics/9',
      '/api/health',
      '/api/places/relics/9',
    ];
    for (const path of blocked) {
      assert.equal(isCacheablePath(path), false, path);
    }
  });
});

describe('같은 조회는 한 주소로 모은다', () => {
  it('쿼리 순서가 달라도 같은 키다', () => {
    const left = canonicalUrl('https://dayplace.croffledev.kr/api/places/map?b=2&a=1');
    const right = canonicalUrl('https://dayplace.croffledev.kr/api/places/map?a=1&b=2');
    assert.equal(left, right);
  });

  it('한 번 받은 지도 응답은 오리진을 다시 부르지 않는다', async () => {
    let calls = 0;
    const cache = memoryCache();
    const jobs = [];
    const ctx = { waitUntil: (job) => jobs.push(job) };
    const fetchImpl = async (request) => {
      calls += 1;
      assert.equal(new URL(request.url).hostname, 'api.dayplace.croffledev.kr');
      return jsonResponse({ ok: true });
    };

    const first = await handleApi(
      new Request('https://dayplace.croffledev.kr/api/places/map?b=2&a=1'),
      ctx,
      { fetchImpl, cache },
    );
    await Promise.all(jobs);
    const second = await handleApi(
      new Request('https://dayplace.croffledev.kr/api/places/map?a=1&b=2'),
      ctx,
      { fetchImpl, cache },
    );

    assert.equal(calls, 1);
    assert.equal(first.headers.get('cache-control'), `public, max-age=${EDGE_CACHE_SECONDS}`);
    assert.deepEqual(await second.json(), { ok: true });
  });

  it('후기는 매번 오리진으로 간다', async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return jsonResponse({ items: [] });
    };
    const request = new Request('https://dayplace.croffledev.kr/api/reviews');
    await handleApi(request, null, { fetchImpl, cache: memoryCache() });
    await handleApi(request, null, { fetchImpl, cache: memoryCache() });
    assert.equal(calls, 2);
  });
});

describe('실패와 쿠키는 담지 않는다', () => {
  it('503과 Set-Cookie는 거절한다', () => {
    assert.equal(canStore(jsonResponse({ ok: false }, 503)), false);
    assert.equal(canStore(jsonResponse({ ok: true }, 200, { 'set-cookie': 'sid=1' })), false);
    assert.equal(canStore(jsonResponse({ ok: true })), true);
  });

  it('503은 다음 요청에서 다시 오리진을 부른다', async () => {
    let calls = 0;
    const cache = memoryCache();
    const fetchImpl = async () => {
      calls += 1;
      return jsonResponse({ ok: false }, 503);
    };
    const request = new Request('https://dayplace.croffledev.kr/api/exhibitions/ex-1');
    await handleApi(request, null, { fetchImpl, cache });
    await handleApi(request, null, { fetchImpl, cache });
    assert.equal(calls, 2);
  });

  it('소장품 그림의 하루 헤더는 남기고 엣지만 60초로 제한한다', () => {
    assert.equal(
      edgeCacheControl('public, max-age=86400'),
      `public, max-age=86400, s-maxage=${EDGE_CACHE_SECONDS}`,
    );
  });
});

describe('화면과 API를 가른다', () => {
  it('API가 아닌 경로는 정적 파일로 보낸다', async () => {
    let assets = 0;
    const response = await worker.fetch(
      new Request('https://dayplace.croffledev.kr/map'),
      {
        ASSETS: {
          fetch() {
            assets += 1;
            return new Response('page');
          },
        },
      },
      {},
    );
    assert.equal(assets, 1);
    assert.equal(await response.text(), 'page');
  });

  it('API 경로는 오리진 호스트로 넘긴다', async () => {
    const calls = [];
    const originalFetch = globalThis.fetch;
    const originalCaches = globalThis.caches;
    globalThis.fetch = async (request) => {
      calls.push(String(request.url));
      return jsonResponse({ ok: true });
    };
    globalThis.caches = { default: memoryCache() };
    try {
      const response = await worker.fetch(
        new Request('https://dayplace.croffledev.kr/api/places/search?q=1'),
        {
          ASSETS: {
            fetch() {
              throw new Error('assets');
            },
          },
        },
        { waitUntil() {} },
      );
      assert.equal(response.status, 200);
      assert.equal(new URL(calls[0]).hostname, 'api.dayplace.croffledev.kr');
    } finally {
      globalThis.fetch = originalFetch;
      globalThis.caches = originalCaches;
    }
  });
});

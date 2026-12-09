/** 엣지가 같은 응답을 다시 쓰는 시간. 브라우저의 max-age와 따로 둔다. */
export const EDGE_CACHE_SECONDS = 60;

export const API_ORIGIN = 'https://api.dayplace.croffledev.kr';

const EXACT_PATHS = new Set(['/api/places/map', '/api/places/search', '/api/exhibitions']);

/**
 * 모두가 같이 보는 GET만 담는다.
 * 후기·관심 요약·소장품 목록과 상세는 주소가 같아도 빼 둔다.
 */
export function isCacheablePath(pathname) {
  if (EXACT_PATHS.has(pathname)) {
    return true;
  }
  if (/^\/api\/exhibitions\/[^/]+$/.test(pathname)) {
    return true;
  }
  if (/^\/api\/places\/relics\/[^/]+\/image$/.test(pathname)) {
    return true;
  }
  if (/^\/api\/places\/tour\/[^/]+\/relics\/[^/]+\/image$/.test(pathname)) {
    return true;
  }
  return /^\/api\/places\/(?:tour|heritage)\/[^/]+$/.test(pathname);
}

/** 쿼리 순서가 달라도 같은 주소로 모은다. 키에는 이 주소만 쓴다. */
export function canonicalUrl(value) {
  const url = new URL(value);
  const entries = [...url.searchParams.entries()].toSorted((left, right) => {
    if (left[0] < right[0]) return -1;
    if (left[0] > right[0]) return 1;
    if (left[1] < right[1]) return -1;
    if (left[1] > right[1]) return 1;
    return 0;
  });
  url.search = '';
  url.hash = '';
  for (const [key, item] of entries) {
    url.searchParams.append(key, item);
  }
  return url.toString();
}

/** 200만 담는다. 503과 Set-Cookie, 비공개로 표시된 응답은 빼 둔다. */
export function canStore(response) {
  if (response.status !== 200) {
    return false;
  }
  if (response.headers.has('set-cookie')) {
    return false;
  }
  const control = response.headers.get('cache-control') ?? '';
  return !/\b(?:private|no-store|no-cache)\b/.test(control);
}

/**
 * 공유 캐시만 60초로 제한한다.
 * 소장품 그림의 max-age는 브라우저용이라 그대로 둔다.
 */
export function edgeCacheControl(current) {
  if (!current) {
    return `public, max-age=${EDGE_CACHE_SECONDS}`;
  }
  if (/\bs-maxage=\d+/.test(current)) {
    return current;
  }
  return `${current}, s-maxage=${EDGE_CACHE_SECONDS}`;
}

export function withEdgeTtl(response) {
  const headers = new Headers(response.headers);
  headers.set('cache-control', edgeCacheControl(headers.get('cache-control')));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function originRequest(request) {
  const target = new URL(request.url);
  const origin = new URL(API_ORIGIN);
  target.protocol = origin.protocol;
  target.hostname = origin.hostname;
  target.port = origin.port;
  return new Request(target, request);
}

export async function handleApi(request, ctx, { fetchImpl, cache }) {
  const forward = () => fetchImpl(originRequest(request), { redirect: 'manual' });
  if (request.method !== 'GET' || !isCacheablePath(new URL(request.url).pathname)) {
    return forward();
  }

  const key = new Request(canonicalUrl(request.url), { method: 'GET' });
  try {
    const hit = await cache.match(key);
    if (hit) {
      return hit;
    }
  } catch {
    return forward();
  }

  const response = await forward();
  if (!canStore(response)) {
    return response;
  }

  const stored = withEdgeTtl(response);
  const write = async () => {
    try {
      await cache.put(key, stored.clone());
    } catch {
      // 보관에 실패해도 이미 받은 응답은 그대로 보낸다.
    }
  };
  if (typeof ctx?.waitUntil === 'function') {
    ctx.waitUntil(write());
  } else {
    await write();
  }
  return stored;
}

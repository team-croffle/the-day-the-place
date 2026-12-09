import { handleApi } from './api-cache.mjs';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApi(request, ctx, { fetchImpl: fetch, cache: caches.default });
    }

    return env.ASSETS.fetch(request);
  },
};

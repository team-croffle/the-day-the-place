import { RELIC_IMAGE_CACHE_CONTROL } from './relic-image-cache';

it('소장품 그림은 공유 캐시가 하루만 보관한다', () => {
  expect(RELIC_IMAGE_CACHE_CONTROL).toBe('public, max-age=86400');
});

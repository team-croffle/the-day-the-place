import type { Exhibition, PlaceSummary } from '@nest-vue/shared';

import { formatWarmCounts, keepExhibitionKey, mergeExhibitionCatalog } from './catalog-warm-plan';

const place: PlaceSummary = {
  source: 'tour',
  id: '129703',
  globalId: 'tour:129703',
  kind: 'museum',
  name: '국립중앙박물관',
  lat: 37.52,
  lng: 126.98,
  address: '서울특별시 용산구',
  category: '박물관',
  summary: '',
};

function row(title: string): Exhibition {
  return {
    id: title,
    title,
    startsOn: '2026-01-01',
    endsOn: '2026-12-31',
    status: 'ongoing',
    placeSource: 'tour',
    placeId: place.id,
    placeName: place.name,
    summary: '',
    imageUrl: null,
    sourceUrl: null,
  };
}

describe('keepExhibitionKey', () => {
  it('keeps yesterday when culture fails and the exhibitions key exists', () => {
    expect(keepExhibitionKey(true, true)).toBe(true);
  });

  it('replaces when culture succeeds, and when the key is missing even if culture failed', () => {
    expect(keepExhibitionKey(false, true)).toBe(false);
    expect(keepExhibitionKey(false, false)).toBe(false);
    expect(keepExhibitionKey(true, false)).toBe(false);
  });
});

describe('mergeExhibitionCatalog', () => {
  it('attaches a region from the place list when culture rows are absent', () => {
    const [merged] = mergeExhibitionCatalog([row('상설전')], [], [place]);

    expect(merged?.region).toBe('11');
    expect(merged?.title).toBe('상설전');
  });
});

describe('formatWarmCounts', () => {
  it('says the exhibition key was kept instead of a count', () => {
    expect(
      formatWarmCounts({
        places: 3,
        exhibitions: 0,
        exhibitionsKept: true,
        details: 1,
        kept: 2,
      }),
    ).toBe('장소 3건, 특별전 유지, 상세 1건, 유지 2건');
  });
});

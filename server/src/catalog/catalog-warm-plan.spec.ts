import type { Exhibition, PlaceSummary } from '@nest-vue/shared';

import { exhibitionWritePlan, mergeExhibitionCatalog } from './catalog-warm-plan';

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

describe('exhibitionWritePlan', () => {
  it('keeps the exhibition key and still writes places when culture fails', () => {
    const plan = exhibitionWritePlan({
      culture: null,
      exhibitionsKeyExists: true,
      stored: [row('옛 수집')],
      places: [place],
    });

    expect(plan).toEqual({ action: 'keep', writePlaces: true });
  });

  it('writes collected rows with a region when the exhibition key is missing', () => {
    const plan = exhibitionWritePlan({
      culture: null,
      exhibitionsKeyExists: false,
      stored: [row('상설전')],
      places: [place],
    });

    expect(plan).toEqual({
      action: 'replace',
      writePlaces: true,
      rows: [expect.objectContaining({ title: '상설전', region: '11' })],
    });
  });

  it('replaces exhibitions when culture succeeds even if a key already exists', () => {
    const plan = exhibitionWritePlan({
      culture: [row('통합전')],
      exhibitionsKeyExists: true,
      stored: [],
      places: [place],
    });

    expect(plan).toEqual({
      action: 'replace',
      writePlaces: true,
      rows: [expect.objectContaining({ title: '통합전' })],
    });
  });
});

describe('mergeExhibitionCatalog', () => {
  it('attaches a region from the place list when culture rows are absent', () => {
    const [merged] = mergeExhibitionCatalog([row('상설전')], [], [place]);

    expect(merged?.region).toBe('11');
    expect(merged?.title).toBe('상설전');
  });
});

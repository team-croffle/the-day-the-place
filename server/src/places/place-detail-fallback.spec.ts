import type { PlaceDetail, PlaceSummary } from '@nest-vue/shared';

import { readPlaceDetail } from './place-detail-fallback';

const summary: PlaceSummary = {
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
  image: 'https://example.test/photo.jpg',
};

const detail: PlaceDetail = {
  ...summary,
  description: '소개',
  designations: null,
};

it('상세 키가 있으면 목록을 읽지 않는다', async () => {
  const readPlaces = jest.fn();
  await expect(readPlaceDetail(summary.id, async () => detail, readPlaces)).resolves.toBe(detail);
  expect(readPlaces).not.toHaveBeenCalled();
});

it('상세 키가 없으면 목록 요약을 그대로 돌려주고 국가유산 칸을 만들지 않는다', async () => {
  const result = await readPlaceDetail(
    summary.id,
    async () => null,
    async () => [summary],
  );
  expect(result).toBe(summary);
  expect(result).not.toHaveProperty('designations');
});

it('같은 번호라도 Tour 장소가 아니면 쓰지 않는다', async () => {
  const heritage: PlaceSummary = { ...summary, source: 'heritage', globalId: 'heritage:129703' };
  await expect(
    readPlaceDetail(
      summary.id,
      async () => null,
      async () => [heritage],
    ),
  ).resolves.toBeNull();
});

it('목록에도 없으면 null이다', async () => {
  await expect(
    readPlaceDetail(
      summary.id,
      async () => null,
      async () => [],
    ),
  ).resolves.toBeNull();
});

it('상세 읽기가 실패하면 목록을 읽지 않는다', async () => {
  const readPlaces = jest.fn();
  await expect(
    readPlaceDetail(
      summary.id,
      async () => {
        throw new Error('down');
      },
      readPlaces,
    ),
  ).rejects.toThrow('down');
  expect(readPlaces).not.toHaveBeenCalled();
});

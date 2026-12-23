import { KOREA_PLACES_BBOX } from '@nest-vue/shared';

import { listTourCatalog } from './tour.client';

function tourResponse(code: string, items: unknown[] = []): Response {
  return new Response(
    JSON.stringify({
      response: {
        header: { resultCode: code, resultMsg: code === '0000' ? 'OK' : 'LIMITED' },
        body: { items: { item: items }, totalCount: items.length },
      },
    }),
    { headers: { 'content-type': 'application/json' } },
  );
}

describe('listTourCatalog', () => {
  it('목록 조회가 하나라도 실패하면 받은 줄을 돌려주지 않는다', async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      if (calls === 2) {
        return tourResponse('99');
      }
      return tourResponse('0000');
    };
    await expect(
      listTourCatalog(KOREA_PLACES_BBOX, {
        apiKey: 'key',
        fetchImpl,
      }),
    ).rejects.toThrow('TourAPI 99');
  });

  it('초당 제한이면 기다렸다가 다시 부른다', async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return tourResponse('23');
      }
      return tourResponse('0000');
    };
    await expect(
      listTourCatalog(
        { swLat: 37.55, swLng: 126.96, neLat: 37.58, neLng: 127.0 },
        { apiKey: 'key', fetchImpl },
      ),
    ).resolves.toEqual({ places: [], modified: {} });
    expect(calls).toBeGreaterThan(1);
  });
});

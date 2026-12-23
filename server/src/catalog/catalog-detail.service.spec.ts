import type { PlaceDetail, PlaceSummary } from '@nest-vue/shared';

import { CatalogDetailService } from './catalog-detail.service';
import type { CatalogKeyValue } from './catalog-kv';
import { placeDetailKey } from './catalog.keys';
import { CatalogStore } from './catalog.store';

class MemoryKv implements CatalogKeyValue {
  readonly values = new Map<string, string>();
  failSet = false;

  async get(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    if (this.failSet) {
      throw new Error('KV set failed');
    }
    this.values.set(key, value);
  }
}

const summary: PlaceSummary = {
  source: 'tour',
  id: '129703',
  globalId: 'tour:129703',
  kind: 'museum',
  name: '국립중앙박물관',
  lat: 37.52,
  lng: 126.98,
  address: '서울',
  category: '박물관',
  summary: '',
};

const detail: PlaceDetail = {
  ...summary,
  description: '상세',
  hours: '10:00-18:00',
  designations: [],
};

describe('CatalogDetailService', () => {
  it('목록에 없는 장소는 Tour를 부르지 않는다', async () => {
    const { service, tour } = await setup();
    await expect(service.read('missing')).resolves.toBeNull();
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('목록에 없는 장소의 이용시간은 없다고 하고 Tour를 부르지 않는다', async () => {
    const { service, tour } = await setup();
    await expect(service.storedHours('missing')).resolves.toBeUndefined();
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('저장된 상세가 없으면 이용시간만 물을 때 Tour를 부르지 않는다', async () => {
    const { service, tour } = await setup();
    await expect(service.storedHours(summary.id)).resolves.toEqual({
      hours: null,
      stored: false,
    });
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('저장된 상세에 이용시간이 없으면 읽은 것으로 두고 Tour를 부르지 않는다', async () => {
    const { service, store, tour } = await setup();
    await store.putPlaceDetail({
      detail: { ...detail, hours: undefined },
      savedAt: new Date().toISOString(),
      modifiedtime: '20261201000000',
      heritageAt: new Date().toISOString(),
    });
    await expect(service.storedHours(summary.id)).resolves.toEqual({
      hours: null,
      stored: true,
    });
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('저장된 상세가 있으면 이용시간만 주고 Tour를 부르지 않는다', async () => {
    const { service, store, tour } = await setup();
    await store.putPlaceDetail({
      detail,
      savedAt: new Date().toISOString(),
      modifiedtime: '20261201000000',
      heritageAt: new Date().toISOString(),
    });
    await expect(service.storedHours(summary.id)).resolves.toEqual({
      hours: '10:00-18:00',
      stored: true,
    });
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('저장된 상세는 Tour를 기다리지 않고 바로 준다', async () => {
    const { service, store, tour } = await setup();
    await store.putPlaceDetail({
      detail,
      savedAt: new Date().toISOString(),
      modifiedtime: '20261201000000',
      heritageAt: new Date().toISOString(),
    });
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('처음 연 상세는 받아서 저장한다', async () => {
    const { service, store, tour } = await setup();
    tour.getByContentId.mockResolvedValue({ ...detail });
    await expect(service.read(summary.id)).resolves.toMatchObject({ id: summary.id });
    await expect(store.placeDetail(summary.id)).resolves.toMatchObject({ description: '상세' });
  });

  it('상세 조회가 실패하면 요약을 주고 저장하지 않는다', async () => {
    const { service, store, tour } = await setup();
    tour.getByContentId.mockRejectedValue(new Error('TourAPI 500'));
    await expect(service.read(summary.id)).resolves.toMatchObject({ id: summary.id, summary: '' });
    await expect(store.placeDetail(summary.id)).resolves.toBeNull();
  });

  it('상세를 받은 뒤 저장만 실패해도 받은 상세를 준다', async () => {
    const { service, tour, kv } = await setup();
    tour.getByContentId.mockResolvedValue({ ...detail });
    kv.failSet = true;
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    expect(kv.values.has(placeDetailKey(summary.id))).toBe(false);
  });

  it('저장만 실패한 상세는 다시 열어도 Tour를 부르지 않는다', async () => {
    const { service, tour, kv } = await setup();
    tour.getByContentId.mockResolvedValue({ ...detail });
    kv.failSet = true;
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    tour.getByContentId.mockClear();
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('저장한 지 30일이 지나면 뒤에서 다시 받는다', async () => {
    const { service, store, tour } = await setup();
    await store.putPlaceDetail({
      detail,
      savedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString(),
      modifiedtime: '20261201000000',
      heritageAt: new Date().toISOString(),
    });
    tour.getByContentId.mockResolvedValue({ ...detail, description: '새 상세' });
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    await waitFor(async () => (await store.placeDetail(summary.id))?.description === '새 상세');
  });

  it('갱신이 실패한 장소는 10분 동안 Tour를 다시 부르지 않는다', async () => {
    const { service, store, tour } = await setup();
    await store.putPlaceDetail({
      detail,
      savedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString(),
      modifiedtime: '20261201000000',
      heritageAt: new Date().toISOString(),
    });
    tour.getByContentId.mockRejectedValue(new Error('TourAPI 500'));
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    await waitFor(async () => tour.getByContentId.mock.calls.length === 1);
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    tour.getByContentId.mockClear();
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
    expect(tour.getByContentId).not.toHaveBeenCalled();
  });

  it('목록 몫을 빼고 300번이 안 남으면 오래된 상세를 갱신하지 않는다', async () => {
    const { service, store, tour } = await setup(299);
    await store.putPlaceDetail({
      detail,
      savedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString(),
      modifiedtime: '20261201000000',
      heritageAt: new Date().toISOString(),
    });
    await expect(service.read(summary.id)).resolves.toMatchObject({ description: '상세' });
    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });
    expect(tour.getByContentId).not.toHaveBeenCalled();
    await expect(store.placeDetail(summary.id)).resolves.toMatchObject({ description: '상세' });
  });
});

async function setup(remaining = 900): Promise<{
  service: CatalogDetailService;
  store: CatalogStore;
  tour: { getByContentId: jest.Mock };
  kv: MemoryKv;
}> {
  const kv = new MemoryKv();
  const store = new CatalogStore(kv);
  await store.replacePlaces({
    places: [summary],
    modified: { [summary.id]: '20261201000000' },
  });
  const tour = { getByContentId: jest.fn() };
  const heritage = { findForPlace: jest.fn().mockResolvedValue([]) };
  const quota = {
    remaining: jest.fn().mockResolvedValue(remaining),
    stopToday: jest.fn(),
  };
  const service = new CatalogDetailService(store, tour, heritage, quota);
  return { service, store, tour, kv };
}

async function waitFor(ready: () => Promise<boolean>, attempt = 0): Promise<void> {
  if (await ready()) {
    return;
  }
  if (attempt >= 20) {
    throw new Error('background refresh did not finish');
  }
  await new Promise((resolve) => {
    setTimeout(resolve, 10);
  });
  await waitFor(ready, attempt + 1);
}

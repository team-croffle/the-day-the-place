import type { CatalogKeyValue } from './catalog-kv';
import { PLACES_KEY } from './catalog.keys';
import { CatalogStore, CatalogUnavailableError, DETAIL_TTL_SECONDS } from './catalog.store';

class MemoryKv implements CatalogKeyValue {
  readonly values = new Map<string, string>();
  readonly ttls = new Map<string, number | undefined>();
  failGet = false;
  gets = 0;

  async get(key: string): Promise<string | null> {
    this.gets += 1;
    if (this.failGet) {
      throw new Error('down');
    }
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    this.values.set(key, value);
    this.ttls.set(key, ttlSeconds);
  }
}

const place = {
  source: 'tour' as const,
  id: '129703',
  globalId: 'tour:129703',
  kind: 'museum' as const,
  name: '국립중앙박물관',
  lat: 37.52,
  lng: 126.98,
  address: '서울',
  category: '박물관',
  summary: '',
};

describe('CatalogStore', () => {
  it('목록 키가 없으면 준비되지 않은 것으로 본다', async () => {
    const store = new CatalogStore(new MemoryKv());
    await expect(store.places()).rejects.toBeInstanceOf(CatalogUnavailableError);
  });

  it('KV 읽기가 실패해도 메모리에 있던 목록을 준다', async () => {
    const kv = new MemoryKv();
    let now = 0;
    const store = new CatalogStore(kv, () => now);
    await store.replacePlaces({ places: [place], modified: { '129703': '20261201000000' } });
    now = 11 * 60 * 1000;
    kv.failGet = true;
    await expect(store.places()).resolves.toEqual([place]);
  });

  it('상세는 60일 만료로 저장한다', async () => {
    const kv = new MemoryKv();
    const store = new CatalogStore(kv);
    await store.putPlaceDetail({
      detail: place,
      savedAt: '2026-12-23T00:00:00.000Z',
      modifiedtime: '20261201000000',
      heritageAt: '2026-12-23T00:00:00.000Z',
    });
    expect(kv.ttls.get('catalog:place:tour:129703')).toBe(DETAIL_TTL_SECONDS);
    await expect(store.placeDetail('129703')).resolves.toMatchObject({ id: '129703' });
  });

  it('KV에서 읽은 상세는 다시 읽지 않는다', async () => {
    const kv = new MemoryKv();
    kv.values.set(
      'catalog:place:tour:129703',
      JSON.stringify({
        detail: place,
        savedAt: '2026-12-23T00:00:00.000Z',
        modifiedtime: '20261201000000',
        heritageAt: '2026-12-23T00:00:00.000Z',
      }),
    );
    const store = new CatalogStore(kv);
    await expect(store.placeDetailRecord('129703')).resolves.toMatchObject({
      detail: { id: '129703' },
    });
    const afterFirst = kv.gets;
    await expect(store.placeDetailRecord('129703')).resolves.toMatchObject({
      detail: { id: '129703' },
    });
    expect(kv.gets).toBe(afterFirst);
  });

  it('없는 상세 키는 기억하지 않는다', async () => {
    const kv = new MemoryKv();
    const store = new CatalogStore(kv);
    await expect(store.placeDetailRecord('129703')).resolves.toBeNull();
    kv.values.set(
      'catalog:place:tour:129703',
      JSON.stringify({
        detail: place,
        savedAt: '2026-12-23T00:00:00.000Z',
        modifiedtime: '20261201000000',
        heritageAt: '2026-12-23T00:00:00.000Z',
      }),
    );
    await expect(store.placeDetailRecord('129703')).resolves.toMatchObject({
      detail: { id: '129703' },
    });
  });

  it('예전 배열 목록도 읽는다', async () => {
    const kv = new MemoryKv();
    kv.values.set(PLACES_KEY, JSON.stringify([place]));
    const store = new CatalogStore(kv);
    await expect(store.places()).resolves.toEqual([place]);
  });
});

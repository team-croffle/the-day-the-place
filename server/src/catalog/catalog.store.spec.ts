import { EXHIBITIONS_KEY, PLACES_KEY, placeDetailKey } from './catalog.keys';
import { CatalogStore, CatalogUnavailableError, type CatalogKeyValue } from './catalog.store';

class MemoryRedis implements CatalogKeyValue {
  readonly values = new Map<string, string>();
  failGet = false;

  async get(key: string): Promise<string | null> {
    if (this.failGet) {
      throw new Error('down');
    }
    return this.values.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async rename(key: string, newKey: string): Promise<void> {
    const value = this.values.get(key);
    if (value === undefined) {
      throw new Error('no such key');
    }
    this.values.delete(key);
    this.values.set(newKey, value);
  }

  async del(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      this.values.delete(key);
    }
  }

  async keys(pattern: string): Promise<string[]> {
    const prefix = pattern.endsWith('*') ? pattern.slice(0, -1) : pattern;
    return [...this.values.keys()].filter((key) => key.startsWith(prefix));
  }

  async setIfAbsent(key: string, value: string): Promise<boolean> {
    if (this.values.has(key)) {
      return false;
    }
    this.values.set(key, value);
    return true;
  }

  async refreshIfValue(key: string, value: string): Promise<boolean> {
    if (this.values.get(key) !== value) {
      return false;
    }
    return true;
  }

  async deleteIfValue(key: string, value: string): Promise<boolean> {
    if (this.values.get(key) !== value) {
      return false;
    }
    this.values.delete(key);
    return true;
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
  it('throws when the list key is missing and does not invent an empty list', async () => {
    const store = new CatalogStore(new MemoryRedis());

    await expect(store.places()).rejects.toBeInstanceOf(CatalogUnavailableError);
    await expect(store.exhibitions()).rejects.toBeInstanceOf(CatalogUnavailableError);
    await expect(store.hasExhibitions()).resolves.toBe(false);
  });

  it('replaces a list only after the next key is written', async () => {
    const redis = new MemoryRedis();
    redis.values.set(PLACES_KEY, JSON.stringify([{ ...place, id: 'old' }]));
    const store = new CatalogStore(redis);

    await store.replacePlaces([place]);

    expect(redis.values.has(`${PLACES_KEY}:next`)).toBe(false);
    expect(JSON.parse(redis.values.get(PLACES_KEY) ?? '')).toEqual([place]);
  });

  it('keeps a missing place detail as null and stores one detail without dropping the lists', async () => {
    const redis = new MemoryRedis();
    const store = new CatalogStore(redis);

    await expect(store.placeDetail(place.id)).resolves.toBeNull();
    await store.putPlaceDetail({ ...place, designations: [] });

    expect(redis.values.has(PLACES_KEY)).toBe(false);
    expect(redis.values.has(EXHIBITIONS_KEY)).toBe(false);
    await expect(store.placeDetail(place.id)).resolves.toMatchObject({ id: place.id });
    expect(redis.values.has(placeDetailKey(place.id))).toBe(true);
  });

  it('treats a redis failure and broken json as a missing catalog', async () => {
    const redis = new MemoryRedis();
    redis.values.set(EXHIBITIONS_KEY, '{');
    const store = new CatalogStore(redis);

    await expect(store.exhibitions()).rejects.toBeInstanceOf(CatalogUnavailableError);
    await expect(store.hasExhibitions()).resolves.toBe(true);

    redis.failGet = true;
    await expect(store.places()).rejects.toBeInstanceOf(CatalogUnavailableError);
    await expect(store.hasExhibitions()).rejects.toBeInstanceOf(CatalogUnavailableError);
    await expect(store.placeDetail(place.id)).rejects.toBeInstanceOf(CatalogUnavailableError);
  });
});

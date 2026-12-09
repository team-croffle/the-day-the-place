import { CATALOG_LOCK_KEY } from './catalog.keys';
import { CatalogStore, type CatalogKeyValue } from './catalog.store';

class ExpiringRedis implements CatalogKeyValue {
  now = 0;
  private readonly values = new Map<string, { value: string; expiresAt: number | null }>();

  async get(key: string): Promise<string | null> {
    const entry = this.live(key);
    return entry?.value ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.values.set(key, { value, expiresAt: null });
  }

  async rename(): Promise<void> {
    throw new Error('unused');
  }

  async del(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      this.values.delete(key);
    }
  }

  async keys(): Promise<string[]> {
    return [];
  }

  async setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean> {
    if (this.live(key)) {
      return false;
    }
    this.values.set(key, { value, expiresAt: this.now + ttlMs });
    return true;
  }

  async refreshIfValue(key: string, value: string, ttlMs: number): Promise<boolean> {
    const entry = this.live(key);
    if (!entry || entry.value !== value) {
      return false;
    }
    entry.expiresAt = this.now + ttlMs;
    return true;
  }

  async deleteIfValue(key: string, value: string): Promise<boolean> {
    const entry = this.live(key);
    if (!entry || entry.value !== value) {
      return false;
    }
    this.values.delete(key);
    return true;
  }

  private live(key: string): { value: string; expiresAt: number | null } | null {
    const entry = this.values.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt !== null && entry.expiresAt <= this.now) {
      this.values.delete(key);
      return null;
    }
    return entry;
  }
}

describe('catalog lock', () => {
  it('죽은 잠금은 시간이 지나면 풀리고, 다른 토큰은 풀지 못한다', async () => {
    const redis = new ExpiringRedis();
    const store = new CatalogStore(redis);

    await expect(store.tryLock('a', 30)).resolves.toBe(true);
    await expect(store.tryLock('b', 30)).resolves.toBe(false);
    await expect(store.unlock('b')).resolves.toBe(false);
    await expect(store.lockHeld()).resolves.toBe(true);

    redis.now = 30;
    await expect(store.lockHeld()).resolves.toBe(false);
    await expect(store.tryLock('b', 30)).resolves.toBe(true);
  });

  it('갱신하면 만료가 늘어난다', async () => {
    const redis = new ExpiringRedis();
    const store = new CatalogStore(redis);
    await store.tryLock('a', 30);
    redis.now = 20;
    await expect(store.refreshLock('a', 30)).resolves.toBe(true);
    redis.now = 40;
    await expect(store.lockHeld()).resolves.toBe(true);
    expect(CATALOG_LOCK_KEY).toBe('catalog:lock');
  });
});

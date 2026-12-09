import type { Exhibition, PlaceDetail, PlaceSummary } from '@nest-vue/shared';

import {
  CATALOG_LOCK_KEY,
  CULTURE_KEY,
  EXHIBITIONS_KEY,
  MERGE_AGAIN_KEY,
  PLACE_DETAIL_PREFIX,
  PLACES_KEY,
  WARMED_AT_KEY,
  placeDetailKey,
} from './catalog.keys';

export class CatalogUnavailableError extends Error {
  constructor() {
    super('Catalog is not ready');
    this.name = 'CatalogUnavailableError';
  }
}

/** 갱신 명령이 쓰고 요청이 읽는다. 구현은 ioredis다. */
export interface CatalogKeyValue {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  rename(key: string, newKey: string): Promise<unknown>;
  del(keys: readonly string[]): Promise<unknown>;
  keys(pattern: string): Promise<string[]>;
  setIfAbsent(key: string, value: string, ttlMs: number): Promise<boolean>;
  refreshIfValue(key: string, value: string, ttlMs: number): Promise<boolean>;
  deleteIfValue(key: string, value: string): Promise<boolean>;
}

export const CATALOG_REDIS = Symbol('CATALOG_REDIS');

export class CatalogStore {
  constructor(private readonly redis: CatalogKeyValue) {}

  async places(): Promise<PlaceSummary[]> {
    return this.readJson<PlaceSummary[]>(PLACES_KEY);
  }

  async exhibitions(): Promise<Exhibition[]> {
    return this.readJson<Exhibition[]>(EXHIBITIONS_KEY);
  }

  /** 키 문자열만 본다. 없으면 false, 연결이 끊기면 예외다. JSON이 깨져 있어도 키는 있는 것이다. */
  async hasExhibitions(): Promise<boolean> {
    const raw = await this.read(EXHIBITIONS_KEY);
    return raw !== null;
  }

  /** 키 문자열이 있으면 true. 연결이 끊기면 예외다. */
  async hasPlaces(): Promise<boolean> {
    const raw = await this.read(PLACES_KEY);
    return raw !== null;
  }

  /** 전시정보(통합) 원문. 키가 없으면 null. 연결이 끊기거나 JSON이 깨지면 예외다. */
  async culture(): Promise<Exhibition[] | null> {
    const raw = await this.read(CULTURE_KEY);
    if (raw === null) {
      return null;
    }
    return this.parse<Exhibition[]>(raw);
  }

  replaceCulture(items: readonly Exhibition[]): Promise<void> {
    return this.replace(CULTURE_KEY, items);
  }

  async warmedAt(): Promise<Date | null> {
    const raw = await this.read(WARMED_AT_KEY);
    if (raw === null) {
      return null;
    }
    const time = Date.parse(raw);
    return Number.isNaN(time) ? null : new Date(time);
  }

  markWarmed(at: Date): Promise<void> {
    return this.write(WARMED_AT_KEY, at.toISOString());
  }

  async placeDetailIds(): Promise<string[]> {
    const keys = await this.redis.keys(`${PLACE_DETAIL_PREFIX}*`);
    return keys
      .filter((key) => key.startsWith(PLACE_DETAIL_PREFIX))
      .map((key) => key.slice(PLACE_DETAIL_PREFIX.length));
  }

  async deletePlaceDetails(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.redis.del(ids.map((id) => placeDetailKey(id)));
  }

  tryLock(token: string, ttlMs: number): Promise<boolean> {
    return this.redis.setIfAbsent(CATALOG_LOCK_KEY, token, ttlMs);
  }

  refreshLock(token: string, ttlMs: number): Promise<boolean> {
    return this.redis.refreshIfValue(CATALOG_LOCK_KEY, token, ttlMs);
  }

  unlock(token: string): Promise<boolean> {
    return this.redis.deleteIfValue(CATALOG_LOCK_KEY, token);
  }

  async lockHeld(): Promise<boolean> {
    const raw = await this.read(CATALOG_LOCK_KEY);
    return raw !== null;
  }

  setMergeAgain(): Promise<void> {
    return this.write(MERGE_AGAIN_KEY, '1');
  }

  async mergePending(): Promise<boolean> {
    const raw = await this.read(MERGE_AGAIN_KEY);
    return raw !== null;
  }

  async takeMergeAgain(): Promise<boolean> {
    const pending = await this.mergePending();
    if (!pending) {
      return false;
    }
    await this.redis.del([MERGE_AGAIN_KEY]);
    return true;
  }

  /** 키가 없으면 null. 연결이 끊기거나 JSON이 깨지면 예외다. */
  async placeDetail(id: string): Promise<PlaceDetail | null> {
    const raw = await this.read(placeDetailKey(id));
    if (raw === null) {
      return null;
    }
    return this.parse<PlaceDetail>(raw);
  }

  replacePlaces(items: readonly PlaceSummary[]): Promise<void> {
    return this.replace(PLACES_KEY, items);
  }

  replaceExhibitions(items: readonly Exhibition[]): Promise<void> {
    return this.replace(EXHIBITIONS_KEY, items);
  }

  putPlaceDetail(detail: PlaceDetail): Promise<void> {
    return this.write(placeDetailKey(detail.id), detail);
  }

  /** 새 키에 다 쓴 뒤 이름을 바꾼다. 실패하면 기존 키가 남는다. */
  private async replace(key: string, value: unknown): Promise<void> {
    const next = `${key}:next`;
    await this.writeRaw(next, JSON.stringify(value));
    try {
      await this.redis.rename(next, key);
    } catch {
      throw new CatalogUnavailableError();
    }
  }

  private async write(key: string, value: unknown): Promise<void> {
    await this.writeRaw(key, JSON.stringify(value));
  }

  private async writeRaw(key: string, raw: string): Promise<void> {
    try {
      await this.redis.set(key, raw);
    } catch {
      throw new CatalogUnavailableError();
    }
  }

  private async readJson<T>(key: string): Promise<T> {
    const raw = await this.read(key);
    if (raw === null) {
      throw new CatalogUnavailableError();
    }
    return this.parse<T>(raw);
  }

  private async read(key: string): Promise<string | null> {
    try {
      return await this.redis.get(key);
    } catch {
      throw new CatalogUnavailableError();
    }
  }

  private parse<T>(raw: string): T {
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new CatalogUnavailableError();
    }
  }
}

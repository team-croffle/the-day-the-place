import type { Exhibition, PlaceDetail, PlaceSummary } from '@nest-vue/shared';

import { EXHIBITIONS_KEY, PLACES_KEY, placeDetailKey } from './catalog.keys';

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

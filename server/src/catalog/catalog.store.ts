import type { Exhibition, PlaceDetail, PlaceSummary } from '@nest-vue/shared';

import type { CatalogKeyValue } from './catalog-kv';
import { CULTURE_KEY, EXHIBITIONS_KEY, PLACES_KEY, placeDetailKey } from './catalog.keys';

export class CatalogUnavailableError extends Error {
  constructor() {
    super('Catalog is not ready');
    this.name = 'CatalogUnavailableError';
  }
}

export const DETAIL_TTL_SECONDS = 60 * 24 * 60 * 60;
const LIST_CACHE_MS = 10 * 60 * 1000;
const SAVED_MEMORY_MS = 5 * 60 * 1000;

export interface StoredPlaceList {
  places: PlaceSummary[];
  modified: Record<string, string>;
}

export interface StoredPlaceDetail {
  detail: PlaceDetail;
  savedAt: string;
  modifiedtime: string | null;
  heritageAt: string | null;
}

interface MemoryEntry<T> {
  value: T;
  at: number;
}

/** KV에 목록·특별전·상세를 두고, 목록과 특별전은 10분 메모리에 둔다. */
export class CatalogStore {
  private placesMemory: MemoryEntry<StoredPlaceList> | null = null;
  private exhibitionsMemory: MemoryEntry<Exhibition[]> | null = null;
  private readonly savedDetails = new Map<string, MemoryEntry<StoredPlaceDetail>>();
  private lastReadOk = true;

  constructor(
    private readonly kv: CatalogKeyValue,
    private readonly now: () => number = () => Date.now(),
  ) {}

  lastCatalogReadOk(): boolean {
    return this.lastReadOk;
  }

  async places(): Promise<PlaceSummary[]> {
    return (await this.placeList()).places;
  }

  async placeList(): Promise<StoredPlaceList> {
    const cached = this.fresh(this.placesMemory, LIST_CACHE_MS);
    if (cached) {
      return cached;
    }
    try {
      const list = await this.readPlaceList();
      this.placesMemory = { value: list, at: this.now() };
      this.lastReadOk = true;
      return list;
    } catch (error) {
      this.lastReadOk = false;
      if (this.placesMemory) {
        return this.placesMemory.value;
      }
      throw error;
    }
  }

  async exhibitions(): Promise<Exhibition[]> {
    const cached = this.fresh(this.exhibitionsMemory, LIST_CACHE_MS);
    if (cached) {
      return cached;
    }
    try {
      const rows = await this.readJson<Exhibition[]>(EXHIBITIONS_KEY);
      this.exhibitionsMemory = { value: rows, at: this.now() };
      this.lastReadOk = true;
      return rows;
    } catch (error) {
      this.lastReadOk = false;
      if (this.exhibitionsMemory) {
        return this.exhibitionsMemory.value;
      }
      throw error;
    }
  }

  async hasExhibitions(): Promise<boolean> {
    return (await this.read(EXHIBITIONS_KEY)) !== null;
  }

  async hasPlaces(): Promise<boolean> {
    return (await this.read(PLACES_KEY)) !== null;
  }

  async culture(): Promise<Exhibition[] | null> {
    const raw = await this.read(CULTURE_KEY);
    if (raw === null) {
      return null;
    }
    return this.parse<Exhibition[]>(raw);
  }

  async replaceCulture(items: readonly Exhibition[]): Promise<void> {
    await this.write(CULTURE_KEY, items);
  }

  async replacePlaces(list: StoredPlaceList): Promise<void> {
    await this.write(PLACES_KEY, list);
    this.placesMemory = { value: list, at: this.now() };
  }

  async replaceExhibitions(items: readonly Exhibition[]): Promise<void> {
    await this.write(EXHIBITIONS_KEY, items);
    this.exhibitionsMemory = { value: [...items], at: this.now() };
  }

  rememberDetail(id: string, record: StoredPlaceDetail): void {
    this.savedDetails.set(id, { value: record, at: this.now() });
  }

  /** 키가 없으면 null. 연결이 끊기거나 JSON이 깨지면 예외다. */
  async placeDetailRecord(id: string): Promise<StoredPlaceDetail | null> {
    const remembered = this.fresh(this.savedDetails.get(id) ?? null, SAVED_MEMORY_MS);
    if (remembered) {
      return remembered;
    }
    const raw = await this.read(placeDetailKey(id));
    if (raw === null) {
      return null;
    }
    const parsed = this.parse<StoredPlaceDetail | PlaceDetail>(raw);
    if ('detail' in parsed && parsed.detail) {
      return parsed;
    }
    return {
      detail: parsed as PlaceDetail,
      savedAt: new Date(0).toISOString(),
      modifiedtime: null,
      heritageAt: null,
    };
  }

  async placeDetail(id: string): Promise<PlaceDetail | null> {
    const record = await this.placeDetailRecord(id);
    return record?.detail ?? null;
  }

  async putPlaceDetail(record: StoredPlaceDetail): Promise<void> {
    await this.write(placeDetailKey(record.detail.id), record, DETAIL_TTL_SECONDS);
    this.rememberDetail(record.detail.id, record);
  }

  private async readPlaceList(): Promise<StoredPlaceList> {
    const raw = await this.read(PLACES_KEY);
    if (raw === null) {
      throw new CatalogUnavailableError();
    }
    const parsed = this.parse<StoredPlaceList | PlaceSummary[]>(raw);
    if (Array.isArray(parsed)) {
      return { places: parsed, modified: {} };
    }
    return parsed;
  }

  private fresh<T>(entry: MemoryEntry<T> | null, ttlMs: number): T | null {
    if (!entry || this.now() - entry.at >= ttlMs) {
      return null;
    }
    return entry.value;
  }

  private async write(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    try {
      await this.kv.set(key, JSON.stringify(value), ttlSeconds);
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
      return await this.kv.get(key);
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

import type { PlaceDesignation, PlaceDetail, PlaceHours, PlaceSummary } from '@nest-vue/shared';

import { CatalogStore, type StoredPlaceDetail } from './catalog.store';

interface DetailTour {
  getByContentId(contentId: string): Promise<PlaceDetail | null>;
}

interface DetailHeritage {
  findForPlace(name: string, address: string): Promise<PlaceDesignation[]>;
}

interface DetailQuota {
  remaining(): Promise<number>;
  stopToday(): Promise<void>;
}

const DETAIL_FRESH_MS = 30 * 24 * 60 * 60 * 1000;
const HERITAGE_RETRY_MS = 24 * 60 * 60 * 1000;
const FAILURE_MEMORY_MS = 10 * 60 * 1000;
const DETAIL_CALLS = 3;
/** 목록 몫을 뺀 뒤에도 이만큼 남아 있어야 오래된 상세를 갱신한다. */
const DETAIL_REFRESH_MIN_REMAINING = 300;

/** 상세는 처음 열 때 받아 KV에 넣고, 이후에는 저장된 값을 바로 준다. */
export class CatalogDetailService {
  private readonly inflight = new Map<string, Promise<PlaceDetail | null>>();
  private readonly failedUntil = new Map<string, number>();
  private firstOpens = 0;

  constructor(
    private readonly catalog: CatalogStore,
    private readonly tour: DetailTour,
    private readonly heritage: DetailHeritage,
    private readonly quota: DetailQuota,
  ) {}

  async read(id: string): Promise<PlaceDetail | null> {
    const places = await this.catalog.places();
    const summary = places.find((place) => place.source === 'tour' && place.id === id);
    if (!summary) {
      return null;
    }
    const stored = await this.catalog.placeDetailRecord(id);
    if (stored) {
      void this.refreshLater(summary, stored);
      return stored.detail;
    }
    if (this.recentlyFailed(id)) {
      return summary;
    }
    return (await this.fetchAndStore(summary, null)) ?? summary;
  }

  /** 저장된 상세의 이용시간만 준다. 없거나 목록에 없으면 Tour를 부르지 않는다. */
  async storedHours(id: string): Promise<PlaceHours | undefined> {
    const places = await this.catalog.places();
    const summary = places.find((place) => place.source === 'tour' && place.id === id);
    if (!summary) {
      return undefined;
    }
    const stored = await this.catalog.placeDetailRecord(id);
    if (!stored) {
      return { hours: null, stored: false };
    }
    return { hours: stored.detail.hours?.trim() || null, stored: true };
  }

  private async refreshLater(summary: PlaceSummary, stored: StoredPlaceDetail): Promise<void> {
    let modifiedtime: string | null = null;
    try {
      modifiedtime = (await this.catalog.placeList()).modified[summary.id] ?? null;
    } catch (error) {
      warn(`목록 수정 시각을 읽지 못했습니다 ${summary.id}: ${messageOf(error)}`);
    }
    const savedAt = Date.parse(stored.savedAt);
    const staleTime = Number.isFinite(savedAt) && Date.now() - savedAt >= DETAIL_FRESH_MS;
    const changed =
      modifiedtime !== null && stored.modifiedtime !== null && modifiedtime > stored.modifiedtime;
    const heritageDue =
      stored.detail.designations === null &&
      Date.now() - Date.parse(stored.heritageAt ?? stored.savedAt) >= HERITAGE_RETRY_MS;
    if (!staleTime && !changed && !heritageDue) {
      return;
    }
    if ((staleTime || changed) && this.recentlyFailed(summary.id)) {
      return;
    }
    await this.refresh(summary, stored, heritageDue && !staleTime && !changed);
  }

  private async refresh(
    summary: PlaceSummary,
    stored: StoredPlaceDetail,
    heritageOnly: boolean,
  ): Promise<void> {
    try {
      if (heritageOnly) {
        await this.refreshHeritage(stored);
        return;
      }
      if (this.firstOpens > 0 || (await this.quota.remaining()) < DETAIL_REFRESH_MIN_REMAINING) {
        return;
      }
      await this.fetchAndStore(summary, stored);
    } catch (error) {
      warn(`상세 갱신 실패 ${summary.id}: ${messageOf(error)}`);
    }
  }

  private async refreshHeritage(stored: StoredPlaceDetail): Promise<void> {
    try {
      const designations = await this.heritage.findForPlace(
        stored.detail.name,
        stored.detail.address,
      );
      await this.catalog.putPlaceDetail({
        ...stored,
        heritageAt: new Date().toISOString(),
        detail: { ...stored.detail, designations },
      });
    } catch (error) {
      warn(`국가유산 재조회 실패 ${stored.detail.id}: ${messageOf(error)}`);
    }
  }

  private async fetchAndStore(
    summary: PlaceSummary,
    previous: StoredPlaceDetail | null,
  ): Promise<PlaceDetail | null> {
    const pending = this.inflight.get(summary.id);
    if (pending) {
      return pending;
    }
    const task = this.load(summary, previous);
    this.inflight.set(summary.id, task);
    try {
      return await task;
    } finally {
      this.inflight.delete(summary.id);
    }
  }

  private async load(
    summary: PlaceSummary,
    previous: StoredPlaceDetail | null,
  ): Promise<PlaceDetail | null> {
    if (!previous) {
      this.firstOpens += 1;
    }
    try {
      if ((await this.quota.remaining()) < DETAIL_CALLS) {
        return previous?.detail ?? null;
      }
      const detail = await this.tour.getByContentId(summary.id);
      if (!detail) {
        this.rememberFailure(summary.id);
        return previous?.detail ?? null;
      }
      const heritageAt = new Date().toISOString();
      try {
        detail.designations = await this.heritage.findForPlace(detail.name, detail.address);
      } catch (error) {
        warn(`국가유산 조회 실패 ${summary.id}: ${messageOf(error)}`);
        detail.designations = null;
      }
      const record: StoredPlaceDetail = {
        detail,
        savedAt: new Date().toISOString(),
        modifiedtime: null,
        heritageAt,
      };
      try {
        record.modifiedtime = (await this.catalog.placeList()).modified[summary.id] ?? null;
        await this.catalog.putPlaceDetail(record);
        this.failedUntil.delete(summary.id);
      } catch (error) {
        warn(`상세 저장 실패 ${summary.id}: ${messageOf(error)}`);
        this.catalog.rememberDetail(summary.id, record);
      }
      return detail;
    } catch (error) {
      if (isTourDailyLimited(error)) {
        await this.quota.stopToday();
      }
      this.rememberFailure(summary.id);
      warn(`상세 조회 실패 ${summary.id}: ${messageOf(error)}`);
      return previous?.detail ?? null;
    } finally {
      if (!previous) {
        this.firstOpens -= 1;
      }
    }
  }

  private recentlyFailed(id: string): boolean {
    const until = this.failedUntil.get(id);
    return until !== undefined && until > Date.now();
  }

  private rememberFailure(id: string): void {
    this.failedUntil.set(id, Date.now() + FAILURE_MEMORY_MS);
  }
}

function isTourDailyLimited(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS') || message.includes('TourAPI 22')
  );
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown';
}

function warn(message: string): void {
  process.stderr.write(`${message}\n`);
}

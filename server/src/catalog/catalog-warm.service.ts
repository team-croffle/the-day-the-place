import { KOREA_PLACES_BBOX, type Exhibition, type PlaceSummary } from '@nest-vue/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { type ExhibitionRow, exhibitions } from '../database/schema';
import { fetchCultureExhibitions } from '../exhibitions/culture-exhibitions';
import { HeritageAdapter } from '../places/adapters/heritage.adapter';
import { TourAdapter } from '../places/adapters/tour.adapter';
import { exhibitionWritePlan } from './catalog-warm-plan';
import {
  DETAIL_ATTEMPTS,
  DETAIL_GAP_MS,
  DETAIL_REFRESH_PER_RUN,
  isTourRateLimited,
  planDetailWork,
  retryDetail,
  seoulDayIndex,
} from './catalog-worker-plan';
import { CatalogStore } from './catalog.store';

export interface CatalogWarmResult {
  places: number;
  exhibitions: number;
  exhibitionsKept: boolean;
  details: number;
  kept: number;
}

@Injectable()
export class CatalogWarmService {
  private readonly logger = new Logger(CatalogWarmService.name);

  constructor(
    private readonly tour: TourAdapter,
    private readonly heritage: HeritageAdapter,
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly config: ConfigService,
    private readonly catalog: CatalogStore,
  ) {}

  async run(): Promise<CatalogWarmResult> {
    const places = await this.tour.listByBbox(KOREA_PLACES_BBOX);
    const culture = await this.cultureOrNull();
    if (culture !== null) {
      await this.catalog.replaceCulture(culture);
    }
    const keyExists = culture === null ? await this.catalog.hasExhibitions() : false;
    const stored =
      culture === null && keyExists
        ? []
        : (await this.db.select().from(exhibitions)).map(toExhibition);
    const plan = exhibitionWritePlan({
      culture,
      exhibitionsKeyExists: keyExists,
      stored,
      places,
    });
    if (plan.action === 'keep') {
      this.logger.warn('전시정보(통합) 실패로 특별전 키를 유지합니다');
    } else {
      if (culture === null) {
        this.logger.warn('전시정보(통합) 실패, 수집 행만 특별전 키로 저장합니다');
      }
      await this.catalog.replaceExhibitions(plan.rows);
    }
    if (plan.writePlaces) {
      await this.catalog.replacePlaces(places);
    }
    const details = await this.warmDetails(places);
    return {
      places: places.length,
      exhibitions: plan.action === 'replace' ? plan.rows.length : 0,
      exhibitionsKept: plan.action === 'keep',
      details: details.stored,
      kept: details.kept,
    };
  }

  private async cultureRows(): Promise<Exhibition[]> {
    const apiKey = this.config.get<string>('CULTURE_API_KEY', '').trim();
    if (apiKey === '') {
      return [];
    }
    const rows = await fetchCultureExhibitions(apiKey, seoulToday());
    this.logger.log(`전시정보(통합) ${rows.length}건`);
    return rows;
  }

  private async cultureOrNull(): Promise<Exhibition[] | null> {
    try {
      return await this.cultureRows();
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown';
      this.logger.warn(`전시정보(통합) 조회 실패: ${reason}`);
      return null;
    }
  }

  private async warmDetails(
    places: readonly PlaceSummary[],
  ): Promise<{ stored: number; kept: number }> {
    const storedIds = await this.catalog.placeDetailIds();
    const plan = planDetailWork(
      places.map((place) => place.id),
      storedIds,
      DETAIL_REFRESH_PER_RUN,
      seoulDayIndex(new Date()),
    );
    await this.catalog.deletePlaceDetails(plan.deleteIds);
    const byId = new Map(places.map((place) => [place.id, place]));
    let stored = 0;
    let kept = 0;
    for (const id of plan.fetchIds) {
      const place = byId.get(id);
      if (!place) {
        continue;
      }
      // 한 장소의 Tour 호출이 끝난 뒤에 다음 장소를 연다.
      // eslint-disable-next-line no-await-in-loop
      const wrote = await this.warmOne(place);
      if (wrote) {
        stored += 1;
      } else {
        kept += 1;
      }
      // eslint-disable-next-line no-await-in-loop
      await delay(DETAIL_GAP_MS);
    }
    return { stored, kept };
  }

  /** 상세를 못 읽으면 false. 그 키는 어제 값으로 남는다. */
  private async warmOne(place: PlaceSummary): Promise<boolean> {
    for (let attempt = 1; attempt <= DETAIL_ATTEMPTS; attempt += 1) {
      try {
        const detail = await this.tour.getByContentId(place.id);
        if (!detail) {
          this.logger.warn(`상세 없음 ${place.id}`);
          return false;
        }
        try {
          detail.designations = await this.heritage.findForPlace(detail.name, detail.address);
        } catch (error) {
          const reason = error instanceof Error ? error.message : 'unknown';
          this.logger.warn(`국가유산 조회 실패 ${place.id}: ${reason}`);
          detail.designations = null;
        }
        await this.catalog.putPlaceDetail(detail);
        return true;
      } catch (error) {
        if (retryDetail(attempt, error)) {
          this.logger.warn(`상세 재시도 ${place.id}: ${messageOf(error)}`);
          // eslint-disable-next-line no-await-in-loop
          await delay(DETAIL_GAP_MS * attempt);
          continue;
        }
        const limited = isTourRateLimited(error) ? '제한' : '유지';
        this.logger.warn(`상세 ${limited} ${place.id}: ${messageOf(error)}`);
        return false;
      }
    }
    return false;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown';
}

function seoulToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}

function toExhibition(row: ExhibitionRow): Exhibition {
  return {
    id: row.id,
    title: row.title,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    status: row.status,
    placeSource: row.placeSource,
    placeId: row.placeId,
    placeName: row.placeName,
    summary: row.summary,
    imageUrl: row.imageUrl,
    sourceUrl: row.sourceUrl,
  };
}

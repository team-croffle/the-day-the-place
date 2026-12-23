import { KOREA_PLACES_BBOX, type Exhibition, type PlaceSummary } from '@nest-vue/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { type ExhibitionRow, exhibitions } from '../database/schema';
import { fetchCultureExhibitions } from '../exhibitions/culture-exhibitions';
import { noteTourFailure, TourAdapter } from '../places/adapters/tour.adapter';
import { CatalogQuota, LIST_ATTEMPTS_PER_DAY } from './catalog-quota';
import { exhibitionWritePlan } from './catalog-warm-plan';
import { CatalogStore } from './catalog.store';

export interface CatalogWarmResult {
  places: number;
  exhibitions: number;
  exhibitionsKept: boolean;
  listCalls: number;
}

@Injectable()
export class CatalogWarmService {
  private readonly logger = new Logger(CatalogWarmService.name);

  constructor(
    private readonly tour: TourAdapter,
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly config: ConfigService,
    private readonly catalog: CatalogStore,
    private readonly quota: CatalogQuota,
  ) {}

  async run(): Promise<CatalogWarmResult> {
    if ((await this.quota.listAttempts()) >= LIST_ATTEMPTS_PER_DAY) {
      throw new Error('list attempts exhausted');
    }
    await this.quota.recordListAttempt();
    let places: PlaceSummary[];
    let modified: Record<string, string>;
    const callsBefore = await this.quota.tourCalls();
    try {
      const listed = await this.tour.listCatalog(KOREA_PLACES_BBOX);
      places = listed.places;
      modified = listed.modified;
    } catch (error) {
      await noteTourFailure(this.quota, error);
      throw error;
    }
    const listCalls = (await this.quota.tourCalls()) - callsBefore;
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
      await this.catalog.replacePlaces({ places, modified });
    }
    return {
      places: places.length,
      exhibitions: plan.action === 'replace' ? plan.rows.length : 0,
      exhibitionsKept: plan.action === 'keep',
      listCalls,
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

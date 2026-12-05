import {
  exhibitionRegion,
  KOREA_PLACES_BBOX,
  type Exhibition,
  type ExhibitionVenue,
  type PlaceSummary,
} from '@nest-vue/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { type ExhibitionRow, exhibitions } from '../database/schema';
import {
  fetchCultureExhibitions,
  omitRowsCoveredByCulture,
} from '../exhibitions/culture-exhibitions';
import { HeritageAdapter } from '../places/adapters/heritage.adapter';
import { TourAdapter } from '../places/adapters/tour.adapter';
import { CatalogStore } from './catalog.store';

const DETAIL_BATCH = 4;

export interface CatalogWarmResult {
  places: number;
  exhibitions: number;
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
    const rows = await this.exhibitions(places);
    await this.catalog.replaceExhibitions(rows);
    await this.catalog.replacePlaces(places);
    const details = await this.warmDetails(places);
    return {
      places: places.length,
      exhibitions: rows.length,
      details: details.stored,
      kept: details.kept,
    };
  }

  private async exhibitions(places: readonly PlaceSummary[]): Promise<Exhibition[]> {
    const stored = (await this.db.select().from(exhibitions)).map(toExhibition);
    const culture = await this.cultureRows();
    const venues: ExhibitionVenue[] = places.map((place) => ({
      source: place.source,
      id: place.id,
      name: place.name,
      address: place.address,
    }));
    return [...omitRowsCoveredByCulture(stored, culture), ...culture].map((row) =>
      Object.assign(row, { region: exhibitionRegion(row, venues) }),
    );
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

  private async warmDetails(
    places: readonly PlaceSummary[],
  ): Promise<{ stored: number; kept: number }> {
    let stored = 0;
    let kept = 0;
    for (let index = 0; index < places.length; index += DETAIL_BATCH) {
      const batch = places.slice(index, index + DETAIL_BATCH);
      // Tour를 장소 수만큼 부르므로 한 묶음만 연다.
      // eslint-disable-next-line no-await-in-loop
      const outcomes = await Promise.all(batch.map((place) => this.warmOne(place)));
      for (const outcome of outcomes) {
        if (outcome) {
          stored += 1;
        } else {
          kept += 1;
        }
      }
    }
    return { stored, kept };
  }

  /** 상세를 못 읽으면 false. 그 키는 어제 값으로 남는다. */
  private async warmOne(place: PlaceSummary): Promise<boolean> {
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
      const reason = error instanceof Error ? error.message : 'unknown';
      this.logger.warn(`상세 유지 ${place.id}: ${reason}`);
      return false;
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

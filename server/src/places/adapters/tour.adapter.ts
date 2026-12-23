import type { MapPlacesQuery, PlaceDetail, PlaceSummary } from '@nest-vue/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { CatalogQuota, isTourDailyLimited } from '../../catalog/catalog-quota';
import {
  getTourPlace,
  listTourCatalog,
  listTourPlaces,
  TOUR_API_DEFAULT_BASE,
  type TourListOptions,
} from './tour.client';
import { toTourPlaceDetail } from './tour.mapper';

const LIST_GAP_MS = 250;

/** 목록 갱신과 상세 조회가 Tour를 부른다. */
@Injectable()
export class TourAdapter {
  private lastCallAt = 0;

  constructor(
    private readonly config: ConfigService,
    private readonly quota: CatalogQuota,
  ) {}

  listByBbox(query: MapPlacesQuery): Promise<PlaceSummary[]> {
    return listTourPlaces(query, this.options(true));
  }

  listCatalog(query: MapPlacesQuery): Promise<{
    places: PlaceSummary[];
    modified: Record<string, string>;
  }> {
    return listTourCatalog(query, this.options(true));
  }

  async getByContentId(contentId: string): Promise<PlaceDetail | null> {
    const found = await getTourPlace(contentId, this.options(false));
    if (!found) {
      return null;
    }
    return toTourPlaceDetail(found.item, found.intro, found.images);
  }

  private options(gap: boolean): TourListOptions {
    return {
      apiKey: this.config.get<string>('TOUR_API_KEY', ''),
      baseUrl: this.config.get<string>('TOUR_API_BASE_URL', TOUR_API_DEFAULT_BASE),
      beforeRequest: async () => {
        await this.quota.beforeTourCall();
        if (gap) {
          const wait = LIST_GAP_MS - (Date.now() - this.lastCallAt);
          if (this.lastCallAt > 0 && wait > 0) {
            await delay(wait);
          }
        }
      },
      afterRequest: async () => {
        this.lastCallAt = Date.now();
        await this.quota.recordTourCall();
      },
    };
  }
}

export function noteTourFailure(quota: CatalogQuota, error: unknown): Promise<void> {
  if (!isTourDailyLimited(error)) {
    return Promise.resolve();
  }
  return quota.stopToday();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

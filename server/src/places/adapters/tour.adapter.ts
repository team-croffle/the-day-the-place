import type { MapPlacesQuery, PlaceDetail, PlaceSummary } from '@nest-vue/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { getTourPlace, listTourPlaces, TOUR_API_DEFAULT_BASE } from './tour.client';
import { toTourPlaceDetail } from './tour.mapper';

/** 갱신 명령만 호출한다. 화면 요청은 Redis를 읽고 여기를 거치지 않는다. */
@Injectable()
export class TourAdapter {
  constructor(private readonly config: ConfigService) {}

  listByBbox(query: MapPlacesQuery): Promise<PlaceSummary[]> {
    return listTourPlaces(query, {
      apiKey: this.config.get<string>('TOUR_API_KEY', ''),
      baseUrl: this.config.get<string>('TOUR_API_BASE_URL', TOUR_API_DEFAULT_BASE),
    });
  }

  async getByContentId(contentId: string): Promise<PlaceDetail | null> {
    const found = await getTourPlace(contentId, {
      apiKey: this.config.get<string>('TOUR_API_KEY', ''),
      baseUrl: this.config.get<string>('TOUR_API_BASE_URL', TOUR_API_DEFAULT_BASE),
    });
    if (!found) {
      return null;
    }
    return toTourPlaceDetail(found.item, found.intro, found.images);
  }
}

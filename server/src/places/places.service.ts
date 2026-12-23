import {
  type MapPlacesQuery,
  type MapPlacesResponse,
  type PlaceDetail,
  type PlaceHours,
  type PlaceSearchQuery,
  type PlaceSearchResult,
  type PlaceSource,
  type Paginated,
  type RelicDetail,
  type RelicSearchHit,
  type RelicSummary,
} from '@nest-vue/shared';
import {
  BadGatewayException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { CatalogDetailService } from '../catalog/catalog-detail.service';
import { CatalogStore, CatalogUnavailableError } from '../catalog/catalog.store';
import { EmuseumCatalog, EmuseumError, isRelicId } from './emuseum';
import { fetchMapPlaces, placesInBbox } from './places-map';
import { searchTourPlaces } from './places-search';

@Injectable()
export class PlacesService {
  private emuseumCatalog: EmuseumCatalog | null = null;

  constructor(
    private readonly catalog: CatalogStore,
    private readonly details: CatalogDetailService,
    private readonly config: ConfigService,
  ) {}

  listMap(query: MapPlacesQuery): Promise<MapPlacesResponse> {
    return fetchMapPlaces(query, async (bbox) => {
      const items = await this.catalog.places();
      return placesInBbox(items, bbox);
    });
  }

  search(query: PlaceSearchQuery): Promise<PlaceSearchResult> {
    return searchTourPlaces(query, () => this.catalog.places());
  }

  async getDetail(source: PlaceSource, id: string): Promise<PlaceDetail> {
    if (source !== 'tour') {
      throw new NotFoundException('Heritage place detail is not available');
    }
    return this.detail(id);
  }

  async getStoredHours(source: PlaceSource, id: string): Promise<PlaceHours> {
    if (source !== 'tour') {
      throw new NotFoundException('Heritage place detail is not available');
    }
    try {
      const hours = await this.details.storedHours(id);
      if (hours === undefined) {
        throw new NotFoundException('Place not found');
      }
      return { hours };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      if (error instanceof CatalogUnavailableError) {
        throw new ServiceUnavailableException(error.message);
      }
      throw error;
    }
  }

  async searchRelics(page: number, name: string): Promise<Paginated<RelicSearchHit>> {
    try {
      return await this.emuseum().searchByName(name, page);
    } catch (error) {
      throw this.relicFailure(error);
    }
  }

  async relicImageById(relicId: string): Promise<{ body: Buffer; type: string }> {
    if (!isRelicId(relicId)) {
      throw new NotFoundException('Relic not found');
    }
    try {
      const image = await this.emuseum().imageForRelic(relicId);
      if (!image) {
        throw new NotFoundException('Relic not found');
      }
      return image;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw this.relicFailure(error);
    }
  }

  async listRelics(id: string, page: number, name: string): Promise<Paginated<RelicSummary>> {
    const place = await this.museum(id);
    try {
      return await this.emuseum().listForMuseum(place.name, page, name);
    } catch (error) {
      throw this.relicFailure(error);
    }
  }

  async getRelic(id: string, relicId: string): Promise<RelicDetail> {
    if (!isRelicId(relicId)) {
      throw new NotFoundException('Relic not found');
    }
    const place = await this.museum(id);
    try {
      const relic = await this.emuseum().detailForMuseum(place.name, relicId);
      if (!relic) {
        throw new NotFoundException('Relic not found');
      }
      return relic;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw this.relicFailure(error);
    }
  }

  async relicImage(id: string, relicId: string): Promise<{ body: Buffer; type: string }> {
    if (!isRelicId(relicId)) {
      throw new NotFoundException('Relic not found');
    }
    const place = await this.museum(id);
    try {
      const image = await this.emuseum().imageForMuseum(place.name, relicId);
      if (!image) {
        throw new NotFoundException('Relic not found');
      }
      return image;
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw this.relicFailure(error);
    }
  }

  private async museum(id: string): Promise<PlaceDetail> {
    const place = await this.detail(id);
    if (place.kind !== 'museum') {
      throw new NotFoundException('Place not found');
    }
    return place;
  }

  private async detail(id: string): Promise<PlaceDetail> {
    try {
      const place = await this.details.read(id);
      if (!place) {
        throw new NotFoundException('Place not found');
      }
      return place;
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        throw new ServiceUnavailableException(error.message);
      }
      throw error;
    }
  }

  private emuseum(): EmuseumCatalog {
    this.emuseumCatalog ??= new EmuseumCatalog({
      apiKey: this.config.get<string>('EMUSEUM_SERVICE_KEY', ''),
    });
    return this.emuseumCatalog;
  }

  private relicFailure(error: unknown): BadGatewayException {
    if (error instanceof EmuseumError) {
      return new BadGatewayException('Relic source failed');
    }
    if (error instanceof BadGatewayException) {
      return error;
    }
    throw error;
  }
}

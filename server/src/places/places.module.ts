import { Module } from '@nestjs/common';

import { CatalogRefreshService } from '../catalog/catalog-refresh.service';
import { CatalogWarmService } from '../catalog/catalog-warm.service';
import { HeritageAdapter } from './adapters/heritage.adapter';
import { TourAdapter } from './adapters/tour.adapter';
import { PlacesController } from './places.controller';
import { PlacesService } from './places.service';

@Module({
  controllers: [PlacesController],
  providers: [
    PlacesService,
    TourAdapter,
    HeritageAdapter,
    CatalogWarmService,
    CatalogRefreshService,
  ],
  exports: [PlacesService, TourAdapter, HeritageAdapter, CatalogWarmService, CatalogRefreshService],
})
export class PlacesModule {}

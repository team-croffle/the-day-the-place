import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { HeritageAdapter } from '../places/adapters/heritage.adapter';
import { TourAdapter } from '../places/adapters/tour.adapter';
import { CatalogDetailService } from './catalog-detail.service';
import { CloudflareCatalogKv, requireCatalogKv } from './catalog-kv';
import { CatalogMergeService } from './catalog-merge.service';
import { CatalogQuota } from './catalog-quota';
import { CatalogWarmService } from './catalog-warm.service';
import { CatalogWorkerService } from './catalog-worker.service';
import { CatalogStore } from './catalog.store';

@Global()
@Module({
  providers: [
    {
      provide: CatalogStore,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new CatalogStore(
          new CloudflareCatalogKv(
            requireCatalogKv({
              accountId: config.get<string>('CLOUDFLARE_ACCOUNT_ID'),
              namespaceId: config.get<string>('CLOUDFLARE_KV_NAMESPACE_ID'),
              apiToken: config.get<string>('CLOUDFLARE_KV_API_TOKEN'),
            }),
          ),
        ),
    },
    CatalogQuota,
    TourAdapter,
    HeritageAdapter,
    CatalogWarmService,
    CatalogMergeService,
    CatalogWorkerService,
    {
      provide: CatalogDetailService,
      inject: [CatalogStore, TourAdapter, HeritageAdapter, CatalogQuota],
      useFactory: (
        catalog: CatalogStore,
        tour: TourAdapter,
        heritage: HeritageAdapter,
        quota: CatalogQuota,
      ) => new CatalogDetailService(catalog, tour, heritage, quota),
    },
  ],
  exports: [
    CatalogStore,
    CatalogMergeService,
    CatalogWarmService,
    CatalogWorkerService,
    CatalogDetailService,
    CatalogQuota,
  ],
})
export class CatalogModule {}

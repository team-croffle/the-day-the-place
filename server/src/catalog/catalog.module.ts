import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

import { requireRedisUrl, startRedis, stopRedis, watchRedisConnection } from './catalog-redis';
import { CATALOG_REDIS, CatalogStore, type CatalogKeyValue } from './catalog.store';

class CatalogRedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(CatalogRedisLifecycle.name);

  constructor(@Inject(CATALOG_REDIS) private readonly redis: Redis) {}

  onModuleInit(): void {
    const watch = watchRedisConnection(this.redis, (message) => {
      this.logger.warn(message);
    });
    startRedis(this.redis, () => {
      watch.fail();
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await stopRedis(this.redis);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: CATALOG_REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): CatalogKeyValue => {
        const url = requireRedisUrl(config.get<string>('REDIS_URL'));
        return new Redis(url, {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          enableOfflineQueue: false,
        });
      },
    },
    CatalogRedisLifecycle,
    {
      provide: CatalogStore,
      inject: [CATALOG_REDIS],
      useFactory: (redis: CatalogKeyValue) => new CatalogStore(redis),
    },
  ],
  exports: [CatalogStore],
})
export class CatalogModule {}

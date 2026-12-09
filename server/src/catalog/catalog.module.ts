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

import { requireRedisUrl, startRedis } from './catalog-redis';
import { CATALOG_REDIS, CatalogStore, type CatalogKeyValue } from './catalog.store';

class CatalogRedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(CatalogRedisLifecycle.name);

  constructor(@Inject(CATALOG_REDIS) private readonly redis: Redis) {}

  onModuleInit(): void {
    startRedis(this.redis, (error) => {
      const reason = error instanceof Error ? error.message : 'unknown';
      this.logger.warn(`Redis 연결 실패. 재연결에 맡깁니다: ${reason}`);
    });
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status === 'end') {
      return;
    }
    await this.redis.quit();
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

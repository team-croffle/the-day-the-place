import { Global, Inject, Module, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

import { CATALOG_REDIS, CatalogStore, type CatalogKeyValue } from './catalog.store';

class CatalogRedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  constructor(@Inject(CATALOG_REDIS) private readonly redis: Redis) {}

  async onModuleInit(): Promise<void> {
    if (this.redis.status === 'wait') {
      await this.redis.connect();
    }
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
        const url = config.get<string>('REDIS_URL', '').trim();
        if (url === '') {
          throw new Error('REDIS_URL is required');
        }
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

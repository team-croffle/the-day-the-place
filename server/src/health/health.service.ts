import type { HealthCheck, HealthStatus } from '@nest-vue/shared';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { CATALOG_REDIS } from '../catalog/catalog.store';
import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { overallHealth } from './health-status';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    @Optional() @Inject(CATALOG_REDIS) private readonly redis?: { ping(): Promise<unknown> },
  ) {}

  async check(): Promise<HealthCheck> {
    const database = await this.checkDatabase();
    const redis = await this.checkRedis();

    return {
      status: overallHealth(database, redis),
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database,
      redis,
    };
  }

  private async checkDatabase(): Promise<HealthStatus> {
    try {
      await this.db.execute(sql`select 1`);
      return 'ok';
    } catch (error) {
      this.logger.warn(`Database health check failed: ${String(error)}`);
      return 'down';
    }
  }

  private async checkRedis(): Promise<HealthStatus> {
    // 헬스 모듈만 띄운 검사에는 Redis가 없다. 전체 앱은 CatalogModule이 내보낸 클라이언트를 핑한다.
    if (!this.redis) {
      return 'ok';
    }
    try {
      await this.redis.ping();
      return 'ok';
    } catch (error) {
      this.logger.warn(`Redis health check failed: ${String(error)}`);
      return 'down';
    }
  }
}

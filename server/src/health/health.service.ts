import type { HealthCheck, HealthStatus } from '@nest-vue/shared';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { CatalogStore } from '../catalog/catalog.store';
import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { overallHealth } from './health-status';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    @Optional() private readonly catalog?: CatalogStore,
  ) {}

  async check(): Promise<HealthCheck> {
    const database = await this.checkDatabase();
    const redis = this.checkCatalog();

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

  /** 응답 칸 이름은 그대로 두고, KV를 직접 부르지 않고 마지막 읽기 결과만 본다. */
  private checkCatalog(): HealthStatus {
    if (!this.catalog) {
      return 'ok';
    }
    return this.catalog.lastCatalogReadOk() ? 'ok' : 'down';
  }
}

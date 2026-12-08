import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';

import {
  CATALOG_REFRESH_MS,
  catalogRefreshEnabled,
  kickWarm,
  type WarmRun,
} from './catalog-refresh';
import { CatalogWarmService } from './catalog-warm.service';
import { CatalogStore, CatalogUnavailableError } from './catalog.store';

@Injectable()
export class CatalogRefreshService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CatalogRefreshService.name);
  private readonly run: WarmRun = { pending: null };
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly warm: CatalogWarmService,
    private readonly catalog: CatalogStore,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!catalogRefreshEnabled()) {
      return;
    }
    await this.warmIfEmpty();
    this.timer = setInterval(() => {
      this.kick();
    }, CATALOG_REFRESH_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** 수집이 끝난 뒤와 주기 실행이 부른다. 이미 돌고 있으면 건너뛴다. */
  kick(): void {
    void kickWarm(this.run, () => this.execute());
  }

  private async warmIfEmpty(): Promise<void> {
    try {
      await this.catalog.places();
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        this.logger.log('카탈로그가 비어 갱신을 시작합니다');
        this.kick();
      }
    }
  }

  private async execute(): Promise<void> {
    try {
      const result = await this.warm.run();
      this.logger.log(
        `장소 ${result.places}건, 특별전 ${result.exhibitions}건, 상세 ${result.details}건, 유지 ${result.kept}건`,
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown';
      this.logger.warn(`카탈로그 갱신 실패: ${reason}`);
    }
  }
}

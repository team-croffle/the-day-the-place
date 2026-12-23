import { Injectable, Logger } from '@nestjs/common';

import { CatalogQuota, LIST_ATTEMPTS_PER_DAY } from './catalog-quota';
import { formatWarmCounts } from './catalog-warm-plan';
import { CatalogWarmService } from './catalog-warm.service';
import {
  keepWarmRetry,
  nextWorkerRun,
  type WorkerAttempt,
  workerRetryMs,
  workerSleepMs,
} from './catalog-worker-plan';
import { CatalogStore } from './catalog.store';

@Injectable()
export class CatalogWorkerService {
  private readonly logger = new Logger(CatalogWorkerService.name);
  private readonly startedAt = new Date();
  /** 목록 갱신이 끝나기 전에는 시각 판단을 다시 하지 않는다. */
  private repeatWarm = false;

  constructor(
    private readonly catalog: CatalogStore,
    private readonly warm: CatalogWarmService,
    private readonly quota: CatalogQuota,
  ) {}

  async loop(stop: AbortSignal): Promise<void> {
    while (!stop.aborted) {
      let placesReady = false;
      try {
        placesReady = await this.catalog.hasPlaces();
      } catch (error) {
        this.logger.warn(`KV를 읽지 못해 갱신을 미룹니다: ${messageOf(error)}`);
        await sleep(workerSleepMs(Number.POSITIVE_INFINITY), stop);
        continue;
      }
      const attempts = await this.quota.listAttempts();
      const decision = nextWorkerRun({
        now: new Date(),
        startedAt: this.startedAt,
        placesReady,
        lastSuccess: await this.quota.warmedAt(),
        listAttempts: attempts,
      });
      const warm = (decision.runNow || this.repeatWarm) && attempts < LIST_ATTEMPTS_PER_DAY;
      if (warm) {
        const attempt = await this.runGuarded(true);
        this.repeatWarm =
          keepWarmRetry(attempt, true) && (await this.quota.listAttempts()) < LIST_ATTEMPTS_PER_DAY;
        if (attempt !== 'done') {
          await sleep(workerRetryMs(attempt, true), stop);
        }
        continue;
      }
      await sleep(workerSleepMs(decision.waitMs), stop);
    }
  }

  /** 한 번만 채운다. 다른 갱신이 잠금을 잡고 있으면 건너뛴다. */
  async runOnce(): Promise<boolean> {
    return (await this.runGuarded(true)) === 'done';
  }

  private async runGuarded(warm: boolean): Promise<WorkerAttempt> {
    const locked = await this.quota.tryLock();
    if (!locked) {
      this.logger.warn('다른 갱신이 잠금을 잡고 있어 건너뜁니다');
      return 'busy';
    }
    try {
      if (warm) {
        const result = await this.warm.run();
        await this.quota.markWarmed(new Date(), result.listCalls);
        this.logger.log(formatWarmCounts(result));
      }
      return 'done';
    } catch (error) {
      this.logger.warn(`카탈로그 갱신 실패: ${messageOf(error)}`);
      return 'failed';
    } finally {
      try {
        await this.quota.unlock();
      } catch {
        // 연결이 끊기면 잠금도 풀린다.
      }
    }
  }
}

function sleep(ms: number, stop: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    stop.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown';
}

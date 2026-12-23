import { Injectable, Logger } from '@nestjs/common';

import { CatalogQuota, LIST_ATTEMPTS_PER_DAY } from './catalog-quota';
import { formatWarmCounts } from './catalog-warm-plan';
import { CatalogWarmService } from './catalog-warm.service';
import {
  keepWarmRetry,
  nextWorkerRun,
  WORKER_POLL_MS,
  type WorkerAttempt,
  workerRetryMs,
  workerSleepMs,
} from './catalog-worker-plan';

@Injectable()
export class CatalogWorkerService {
  private readonly logger = new Logger(CatalogWorkerService.name);
  /** 목록 갱신이 끝나기 전에는 시각 판단을 다시 하지 않는다. */
  private repeatWarm = false;

  constructor(
    private readonly warm: CatalogWarmService,
    private readonly quota: CatalogQuota,
  ) {}

  async loop(stop: AbortSignal): Promise<void> {
    while (!stop.aborted) {
      let lastSuccess: Date | null = null;
      let attempts = 0;
      try {
        lastSuccess = await this.quota.warmedAt();
        attempts = await this.quota.listAttempts();
      } catch (error) {
        this.logger.warn(`Postgres를 읽지 못해 갱신을 미룹니다: ${messageOf(error)}`);
        await sleep(WORKER_POLL_MS, stop);
        continue;
      }
      const decision = nextWorkerRun({
        now: new Date(),
        lastSuccess,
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

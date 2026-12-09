import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';

import { CatalogMergeService } from './catalog-merge.service';
import { formatWarmCounts } from './catalog-warm-plan';
import { CatalogWarmService } from './catalog-warm.service';
import { LOCK_REFRESH_MS, LOCK_TTL_MS, nextWorkerRun, workerSleepMs } from './catalog-worker-plan';
import { CatalogStore } from './catalog.store';

@Injectable()
export class CatalogWorkerService {
  private readonly logger = new Logger(CatalogWorkerService.name);
  private readonly startedAt = new Date();

  constructor(
    private readonly catalog: CatalogStore,
    private readonly warm: CatalogWarmService,
    private readonly merge: CatalogMergeService,
  ) {}

  async loop(stop: AbortSignal): Promise<void> {
    while (!stop.aborted) {
      let placesReady = false;
      try {
        placesReady = await this.catalog.hasPlaces();
      } catch (error) {
        this.logger.warn(`Redis를 읽지 못해 갱신을 미룹니다: ${messageOf(error)}`);
        await sleep(workerSleepMs(Number.POSITIVE_INFINITY), stop);
        continue;
      }
      const decision = nextWorkerRun({
        now: new Date(),
        startedAt: this.startedAt,
        placesReady,
        lastSuccess: await this.readWarmedAt(),
      });
      const flagged = await this.readMergeFlag();
      if (decision.runNow || flagged) {
        const ran = await this.runGuarded(decision.runNow);
        if (!ran) {
          await sleep(workerSleepMs(Number.POSITIVE_INFINITY), stop);
        }
        continue;
      }
      await sleep(workerSleepMs(decision.waitMs), stop);
    }
  }

  /** 한 번만 채운다. 다른 작업자가 잠금을 잡고 있으면 건너뛴다. */
  runOnce(): Promise<boolean> {
    return this.runGuarded(true);
  }

  private async runGuarded(warm: boolean): Promise<boolean> {
    const token = randomUUID();
    const locked = await this.catalog.tryLock(token, LOCK_TTL_MS);
    if (!locked) {
      this.logger.warn('다른 갱신이 잠금을 잡고 있어 건너뜁니다');
      return false;
    }
    let lost = false;
    const beat = setInterval(() => {
      void this.beat(token, () => {
        lost = true;
      });
    }, LOCK_REFRESH_MS);
    try {
      if (warm) {
        const result = await this.warm.run();
        if (lost) {
          throw new Error('catalog lock lost');
        }
        await this.catalog.markWarmed(new Date());
        this.logger.log(formatWarmCounts(result));
      }
      if ((await this.catalog.takeMergeAgain()) || !warm) {
        await this.merge.mergeOnce();
      }
      return !lost;
    } catch (error) {
      this.logger.warn(`카탈로그 갱신 실패: ${messageOf(error)}`);
      return false;
    } finally {
      clearInterval(beat);
      try {
        await this.catalog.unlock(token);
      } catch {
        // 잠금은 TTL이 지나면 풀린다.
      }
    }
  }

  private async beat(token: string, onLost: () => void): Promise<void> {
    try {
      const ok = await this.catalog.refreshLock(token, LOCK_TTL_MS);
      if (!ok) {
        onLost();
      }
    } catch {
      onLost();
    }
  }

  private async readWarmedAt(): Promise<Date | null> {
    try {
      return await this.catalog.warmedAt();
    } catch {
      return null;
    }
  }

  private async readMergeFlag(): Promise<boolean> {
    try {
      return await this.catalog.mergePending();
    } catch {
      return false;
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

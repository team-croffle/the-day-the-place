import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { Pool, PoolClient } from 'pg';

import { DRIZZLE, PG_POOL } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { catalogDay, catalogMeta } from '../database/schema';

export const TOUR_DAILY_CAP = 900;
export const LIST_ATTEMPTS_PER_DAY = 3;
const LOCK_KEY = 87421001;

export function seoulDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
}

export function isTourDailyLimited(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS') || message.includes('TourAPI 22')
  );
}

/** 하루 Tour 호출 수, 목록 시도, 마지막 성공 시각, 갱신 잠금. */
@Injectable()
export class CatalogQuota {
  private lockClient: PoolClient | null = null;

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    @Inject(PG_POOL) private readonly pool: Pool,
  ) {}

  async beforeTourCall(): Promise<void> {
    const day = await this.ensureDay();
    if (day.tourStopped || day.tourCalls >= TOUR_DAILY_CAP) {
      throw new Error('Tour daily cap reached');
    }
  }

  async recordTourCall(): Promise<void> {
    const day = seoulDay();
    await this.ensureDay();
    await this.db
      .update(catalogDay)
      .set({ tourCalls: sql`${catalogDay.tourCalls} + 1` })
      .where(eq(catalogDay.day, day));
  }

  async stopToday(): Promise<void> {
    await this.ensureDay();
    await this.db
      .update(catalogDay)
      .set({ tourStopped: true })
      .where(eq(catalogDay.day, seoulDay()));
  }

  async remaining(): Promise<number> {
    const day = await this.ensureDay();
    if (day.tourStopped) {
      return 0;
    }
    const reserved = (await this.listedToday()) ? 0 : await this.listCalls();
    return Math.max(0, TOUR_DAILY_CAP - day.tourCalls - reserved);
  }

  async tourCalls(): Promise<number> {
    return (await this.ensureDay()).tourCalls;
  }

  async listAttempts(): Promise<number> {
    return (await this.ensureDay()).listAttempts;
  }

  async recordListAttempt(): Promise<number> {
    await this.ensureDay();
    const day = seoulDay();
    const [row] = await this.db
      .update(catalogDay)
      .set({ listAttempts: sql`${catalogDay.listAttempts} + 1` })
      .where(eq(catalogDay.day, day))
      .returning({ listAttempts: catalogDay.listAttempts });
    return row?.listAttempts ?? LIST_ATTEMPTS_PER_DAY;
  }

  async warmedAt(): Promise<Date | null> {
    const [row] = await this.db.select().from(catalogMeta).where(eq(catalogMeta.id, 1));
    return row?.warmedAt ?? null;
  }

  async markWarmed(at: Date, listCalls: number): Promise<void> {
    await this.db
      .insert(catalogMeta)
      .values({ id: 1, warmedAt: at, listCalls })
      .onConflictDoUpdate({ target: catalogMeta.id, set: { warmedAt: at, listCalls } });
  }

  async tryLock(): Promise<boolean> {
    if (this.lockClient) {
      return false;
    }
    const client = await this.pool.connect();
    try {
      const result = await client.query<{ locked: boolean }>(
        'select pg_try_advisory_lock($1) as locked',
        [LOCK_KEY],
      );
      if (!result.rows[0]?.locked) {
        client.release();
        return false;
      }
      this.lockClient = client;
      return true;
    } catch (error) {
      client.release();
      throw error;
    }
  }

  async unlock(): Promise<void> {
    const client = this.lockClient;
    if (!client) {
      return;
    }
    this.lockClient = null;
    try {
      await client.query('select pg_advisory_unlock($1)', [LOCK_KEY]);
    } finally {
      client.release();
    }
  }

  async lockHeld(): Promise<boolean> {
    const result = await this.pool.query<{ held: boolean }>(
      `select exists(
         select 1 from pg_locks
         where locktype = 'advisory'
           and classid = 0
           and objid = $1
           and objsubid = 1
           and granted
       ) as held`,
      [LOCK_KEY],
    );
    return result.rows[0]?.held === true;
  }

  private async listedToday(): Promise<boolean> {
    const warmedAt = await this.warmedAt();
    return warmedAt !== null && seoulDay(warmedAt) === seoulDay();
  }

  private async listCalls(): Promise<number> {
    const [row] = await this.db.select().from(catalogMeta).where(eq(catalogMeta.id, 1));
    return row?.listCalls ?? 0;
  }

  private async ensureDay(): Promise<{
    tourCalls: number;
    listAttempts: number;
    tourStopped: boolean;
  }> {
    const day = seoulDay();
    await this.db.insert(catalogDay).values({ day }).onConflictDoNothing();
    const [row] = await this.db.select().from(catalogDay).where(eq(catalogDay.day, day));
    return {
      tourCalls: row?.tourCalls ?? 0,
      listAttempts: row?.listAttempts ?? 0,
      tourStopped: row?.tourStopped ?? false,
    };
  }
}

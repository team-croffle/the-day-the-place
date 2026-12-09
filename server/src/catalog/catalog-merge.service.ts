import type { Exhibition, PlaceSummary } from '@nest-vue/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { type ExhibitionRow, exhibitions } from '../database/schema';
import { ingestExhibitionPlan } from './catalog-worker-plan';
import { CatalogStore, CatalogUnavailableError } from './catalog.store';

@Injectable()
export class CatalogMergeService {
  private readonly logger = new Logger(CatalogMergeService.name);

  constructor(
    private readonly catalog: CatalogStore,
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
  ) {}

  /** 수집이 커밋된 뒤 부른다. 작업자가 잠금을 잡고 있으면 깃발만 세우고 바로 돌아간다. */
  async afterIngest(): Promise<void> {
    try {
      if (await this.catalog.lockHeld()) {
        await this.catalog.setMergeAgain();
        return;
      }
      await this.mergeOnce();
    } catch (error) {
      this.logger.warn(`특별전 합치기 실패: ${messageOf(error)}`);
    }
  }

  async mergeOnce(): Promise<void> {
    const plan = ingestExhibitionPlan({
      culture: await this.readCulture(),
      places: await this.readPlaces(),
      stored: (await this.db.select().from(exhibitions)).map(toExhibition),
    });
    if (plan.action === 'replace') {
      await this.catalog.replaceExhibitions(plan.rows);
    }
  }

  private async readCulture(): Promise<Exhibition[] | null> {
    try {
      return await this.catalog.culture();
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        return null;
      }
      throw error;
    }
  }

  private async readPlaces(): Promise<PlaceSummary[] | null> {
    try {
      return await this.catalog.places();
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        return null;
      }
      throw error;
    }
  }
}

function toExhibition(row: ExhibitionRow): Exhibition {
  return {
    id: row.id,
    title: row.title,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    status: row.status,
    placeSource: row.placeSource,
    placeId: row.placeId,
    placeName: row.placeName,
    summary: row.summary,
    imageUrl: row.imageUrl,
    sourceUrl: row.sourceUrl,
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown';
}

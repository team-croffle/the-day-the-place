import type { PlaceSource, VisitItem } from '@nest-vue/shared';
import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { reviews, visits } from '../database/schema';
import { PlacesService } from '../places/places.service';
import { arrivalAllowed } from './visit-rules';

@Injectable()
export class VisitsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly places: PlacesService,
  ) {}

  async listMine(userId: string): Promise<VisitItem[]> {
    const rows = await this.db
      .select({ visit: visits, reviewId: reviews.id })
      .from(visits)
      .leftJoin(reviews, eq(reviews.visitId, visits.id))
      .where(eq(visits.userId, userId))
      .orderBy(desc(visits.visitedAt));
    return rows.map((row) => this.toItem(row.visit, row.reviewId));
  }

  async checkIn(
    userId: string,
    input: { source: PlaceSource; placeId: string; lat: number; lng: number; accuracy: number },
  ): Promise<VisitItem> {
    const placeId = input.placeId.trim();
    if (!placeId || placeId.includes('/') || placeId.includes(',')) {
      throw new BadRequestException('place');
    }
    let place;
    try {
      place = await this.places.getDetail(input.source, placeId);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new BadGatewayException('place');
    }
    const [last] = await this.db
      .select({ visitedAt: visits.visitedAt })
      .from(visits)
      .where(
        and(
          eq(visits.userId, userId),
          eq(visits.source, place.source),
          eq(visits.placeId, place.id),
        ),
      )
      .orderBy(desc(visits.visitedAt))
      .limit(1);
    const decision = arrivalAllowed({
      user: { lat: input.lat, lng: input.lng },
      accuracyM: input.accuracy,
      place: { lat: place.lat, lng: place.lng },
      lastVisitedAt: last?.visitedAt ?? null,
      now: new Date(),
    });
    if (!decision.ok) throw new BadRequestException(decision.reason);
    const [row] = await this.db
      .insert(visits)
      .values({
        userId,
        source: place.source,
        placeId: place.id,
        name: place.name,
        kind: place.kind,
      })
      .returning();
    if (!row) throw new BadRequestException('place');
    return this.toItem(row, null);
  }

  private toItem(row: typeof visits.$inferSelect, reviewId: string | null): VisitItem {
    return {
      id: row.id,
      source: row.source,
      placeId: row.placeId,
      name: row.name,
      kind: row.kind,
      visitedAt: row.visitedAt.toISOString(),
      reviewId,
    };
  }
}

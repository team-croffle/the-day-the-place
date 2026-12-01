import {
  REVIEW_PAGE_SIZE,
  type PlaceKind,
  type PlaceSource,
  type ReviewItem,
  type ReviewList,
} from '@nest-vue/shared';
import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, count, desc, eq, isNull, sum } from 'drizzle-orm';

import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { reviews, users, visits } from '../database/schema';
import { PlacesService } from '../places/places.service';
import {
  normalizeRating,
  normalizeReviewBody,
  reviewAverage,
  reviewCreateDecision,
  reviewListWindow,
} from './review-rules';

function isUniqueViolation(error: unknown): boolean {
  const current = error as { code?: string; cause?: { code?: string } };
  return current.code === '23505' || current.cause?.code === '23505';
}

interface CreateReviewInput {
  source: PlaceSource;
  placeId: string;
  name: string;
  kind: PlaceKind;
  body: string;
  rating: number;
  visitId?: string | null;
}

@Injectable()
export class ReviewsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly places: PlacesService,
  ) {}

  async listForPlace(
    userId: string,
    source: PlaceSource,
    placeId: string,
    requestedPage: number,
  ): Promise<ReviewList> {
    const where = and(eq(reviews.source, source), eq(reviews.placeId, placeId.trim()));
    const [summary] = await this.db
      .select({ total: count(), ratingSum: sum(reviews.rating) })
      .from(reviews)
      .where(where);
    const total = Number(summary?.total ?? 0);
    const window = reviewListWindow(total, requestedPage);
    const rows = await this.db
      .select({ review: reviews, authorName: users.name })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(where)
      .orderBy(desc(reviews.createdAt))
      .limit(REVIEW_PAGE_SIZE)
      .offset(window.offset);
    const [mine] = userId
      ? await this.db
          .select({ id: reviews.id })
          .from(reviews)
          .where(and(where, eq(reviews.userId, userId), isNull(reviews.visitId)))
          .limit(1)
      : [];
    return {
      items: rows.map((row) => this.toItem(row.review, row.authorName, userId)),
      page: window.page,
      size: REVIEW_PAGE_SIZE,
      total,
      totalPages: window.totalPages,
      average: reviewAverage(Number(summary?.ratingSum ?? 0), total),
      mineUnverified: Boolean(mine),
    };
  }

  async listMine(userId: string): Promise<ReviewItem[]> {
    const rows = await this.db
      .select({ review: reviews, authorName: users.name })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(eq(reviews.userId, userId))
      .orderBy(desc(reviews.createdAt));
    return rows.map((row) => this.toItem(row.review, row.authorName, userId));
  }

  async create(userId: string, input: CreateReviewInput): Promise<ReviewItem> {
    const body = normalizeReviewBody(input.body);
    const rating = normalizeRating(input.rating);
    const placeId = input.placeId.trim();
    const visitId = input.visitId?.trim() || null;
    if (rating === null) throw new BadRequestException('rating');
    if (!body || !placeId || placeId.includes('/') || placeId.includes(',')) {
      throw new BadRequestException(body ? 'place' : 'body');
    }
    const [visit] = visitId
      ? await this.db.select().from(visits).where(eq(visits.id, visitId)).limit(1)
      : [];
    const [existingReview] = visit
      ? await this.db
          .select({ id: reviews.id })
          .from(reviews)
          .where(eq(reviews.visitId, visit.id))
          .limit(1)
      : [];
    const [unverified] = visitId
      ? []
      : await this.db
          .select({ id: reviews.id })
          .from(reviews)
          .where(
            and(
              eq(reviews.userId, userId),
              eq(reviews.source, input.source),
              eq(reviews.placeId, placeId),
              isNull(reviews.visitId),
            ),
          )
          .limit(1);
    const decision = reviewCreateDecision({
      visitId,
      visitFound: Boolean(visit),
      visitOwned: visit?.userId === userId,
      visitSamePlace: visit?.source === input.source && visit.placeId === placeId,
      visitHasReview: Boolean(existingReview),
      unverifiedExists: Boolean(unverified),
    });
    if (!decision.ok) throw new BadRequestException(decision.reason);

    const place = visit
      ? { source: visit.source, id: visit.placeId, name: visit.name, kind: visit.kind }
      : await this.loadPlace(input.source, placeId);
    let row: typeof reviews.$inferSelect | undefined;
    try {
      [row] = await this.db
        .insert(reviews)
        .values({
          userId,
          source: place.source,
          placeId: place.id,
          name: place.name,
          kind: place.kind,
          body,
          rating,
          visitId,
        })
        .returning();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BadRequestException(visitId ? 'duplicate' : 'unverified');
      }
      throw error;
    }
    if (!row) throw new BadRequestException('body');
    const [author] = await this.db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return this.toItem(row, author?.name ?? '', userId);
  }

  async update(
    userId: string,
    id: string,
    input: { body: string; rating: number },
  ): Promise<ReviewItem> {
    const body = normalizeReviewBody(input.body);
    const rating = normalizeRating(input.rating);
    if (rating === null) throw new BadRequestException('rating');
    if (!body) throw new BadRequestException('body');
    const [row] = await this.db
      .update(reviews)
      .set({ body, rating, updatedAt: new Date() })
      .where(and(eq(reviews.id, id), eq(reviews.userId, userId)))
      .returning();
    if (!row) throw new NotFoundException();
    const [author] = await this.db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return this.toItem(row, author?.name ?? '', userId);
  }

  async remove(userId: string, id: string): Promise<void> {
    const [row] = await this.db
      .delete(reviews)
      .where(and(eq(reviews.id, id), eq(reviews.userId, userId)))
      .returning({ id: reviews.id });
    if (!row) throw new NotFoundException();
  }

  private async loadPlace(source: PlaceSource, placeId: string) {
    try {
      return await this.places.getDetail(source, placeId);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new BadGatewayException('place');
    }
  }

  private toItem(row: typeof reviews.$inferSelect, authorName: string, userId: string): ReviewItem {
    return {
      id: row.id,
      source: row.source,
      placeId: row.placeId,
      name: row.name,
      kind: row.kind,
      body: row.body,
      rating: row.rating,
      visitId: row.visitId,
      authorName,
      mine: row.userId === userId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}

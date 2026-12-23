import { randomBytes } from 'node:crypto';

import type {
  PlaceSummary,
  PlanCard,
  PlanDetail,
  PlanStop,
  SavePlanPayload,
} from '@nest-vue/shared';
import {
  canReadPlan,
  catalogPlaceForPlan,
  groupPlanStops,
  isListedPlan,
  isPlanTransport,
  isPlanVisibility,
  planDays,
  planTitle,
} from '@nest-vue/shared';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';

import { CatalogStore, CatalogUnavailableError } from '../catalog/catalog.store';
import { DRIZZLE } from '../database/database.constants';
import type { DrizzleDb } from '../database/database.module';
import { planStops, plans, users, type PlanRow, type PlanStopRow } from '../database/schema';

export interface PlanStopInput {
  date: string;
  source: PlaceSummary['source'];
  placeId: string;
}

@Injectable()
export class PlansService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly catalog: CatalogStore,
  ) {}

  async listMine(userId: string): Promise<PlanCard[]> {
    const rows = await this.db
      .select({ plan: plans, authorName: users.name })
      .from(plans)
      .innerJoin(users, eq(plans.userId, users.id))
      .where(eq(plans.userId, userId))
      .orderBy(desc(plans.updatedAt));
    return this.cards(rows);
  }

  async listShared(): Promise<PlanCard[]> {
    const rows = await this.db
      .select({ plan: plans, authorName: users.name })
      .from(plans)
      .innerJoin(users, eq(plans.userId, users.id))
      .where(eq(plans.visibility, 'public'))
      .orderBy(desc(plans.updatedAt))
      .limit(48);
    return (await this.cards(rows)).filter((card) => isListedPlan(card.visibility));
  }

  async read(id: string, userId: string | null): Promise<PlanDetail> {
    const found = await this.find(id);
    const allowed =
      found !== null &&
      canReadPlan({
        visibility: found.plan.visibility,
        owner: found.plan.userId === userId,
        byToken: false,
      });
    if (!found || !allowed) {
      throw new NotFoundException('Plan not found');
    }
    return this.detail(found.plan, found.authorName, userId);
  }

  async readByToken(token: string, userId: string | null): Promise<PlanDetail> {
    const [found] = await this.db
      .select({ plan: plans, authorName: users.name })
      .from(plans)
      .innerJoin(users, eq(plans.userId, users.id))
      .where(eq(plans.shareToken, token))
      .limit(1);
    if (
      !found ||
      !canReadPlan({
        visibility: found.plan.visibility,
        owner: found.plan.userId === userId,
        byToken: true,
      })
    ) {
      throw new NotFoundException('Plan not found');
    }
    return this.detail(found.plan, found.authorName, userId);
  }

  async create(userId: string, input: SavePlanPayload): Promise<PlanDetail> {
    const saved = this.meta(input);
    const [row] = await this.db
      .insert(plans)
      .values({
        userId,
        title: saved.title,
        startsOn: saved.startsOn,
        endsOn: saved.endsOn,
        visibility: saved.visibility,
        transport: saved.transport,
        shareToken: randomBytes(16).toString('hex'),
      })
      .returning();
    if (!row) throw new BadRequestException('plan');
    const authorName = await this.authorName(userId);
    return this.toDetail(row, authorName, [], userId);
  }

  async update(userId: string, id: string, input: SavePlanPayload): Promise<PlanDetail> {
    const saved = this.meta(input);
    const owned = await this.owned(userId, id);
    const row = await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(plans)
        .set({
          title: saved.title,
          startsOn: saved.startsOn,
          endsOn: saved.endsOn,
          visibility: saved.visibility,
          transport: saved.transport,
          updatedAt: new Date(),
        })
        .where(and(eq(plans.id, id), eq(plans.userId, userId)))
        .returning();
      if (!updated) throw new NotFoundException('Plan not found');
      await tx
        .delete(planStops)
        .where(and(eq(planStops.planId, id), notInArray(planStops.onDate, saved.days)));
      return updated;
    });
    return this.detail(row, owned.authorName, userId);
  }

  async replaceStops(
    userId: string,
    id: string,
    stops: readonly PlanStopInput[],
  ): Promise<PlanDetail> {
    const owned = await this.owned(userId, id);
    const dates = planDays(owned.plan.startsOn, owned.plan.endsOn);
    const grouped = dates ? groupPlanStops(dates, stops) : null;
    if (!grouped) throw new BadRequestException('stops');
    const catalog = await this.placeIndex();
    const values = [...grouped.entries()].flatMap(([date, day]) =>
      day.map((stop, position) => {
        const place = catalog.get(`${stop.source}:${stop.placeId}`) ?? null;
        if (!place || !catalogPlaceForPlan(place)) throw new NotFoundException('Place not found');
        return {
          planId: id,
          onDate: date,
          position,
          source: place.source,
          placeId: place.id,
          name: place.name,
          kind: place.kind,
          lat: place.lat,
          lng: place.lng,
          imageUrl: place.thumbnail || place.image || null,
        };
      }),
    );
    await this.db.transaction(async (tx) => {
      await tx.delete(planStops).where(eq(planStops.planId, id));
      if (values.length > 0) await tx.insert(planStops).values(values);
      await tx.update(plans).set({ updatedAt: new Date() }).where(eq(plans.id, id));
    });
    return this.detail(owned.plan, owned.authorName, userId);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.owned(userId, id);
    await this.db.delete(plans).where(and(eq(plans.id, id), eq(plans.userId, userId)));
  }

  private meta(input: SavePlanPayload): {
    title: string;
    startsOn: string;
    endsOn: string;
    visibility: SavePlanPayload['visibility'];
    transport: SavePlanPayload['transport'];
    days: string[];
  } {
    const title = planTitle(input.title);
    const days = planDays(input.startsOn, input.endsOn);
    if (
      !title ||
      !days ||
      !isPlanVisibility(input.visibility) ||
      !isPlanTransport(input.transport)
    ) {
      throw new BadRequestException('plan');
    }
    return {
      title,
      startsOn: days[0] ?? input.startsOn,
      endsOn: days.at(-1) ?? input.endsOn,
      visibility: input.visibility,
      transport: input.transport,
      days,
    };
  }

  private async placeIndex(): Promise<Map<string, PlaceSummary>> {
    try {
      const places = await this.catalog.places();
      return new Map(places.map((place) => [`${place.source}:${place.id}`, place]));
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        throw new ServiceUnavailableException(error.message);
      }
      throw error;
    }
  }

  private async owned(userId: string, id: string): Promise<{ plan: PlanRow; authorName: string }> {
    const found = await this.find(id);
    if (!found || found.plan.userId !== userId) throw new NotFoundException('Plan not found');
    return found;
  }

  private async find(id: string): Promise<{ plan: PlanRow; authorName: string } | null> {
    const [found] = await this.db
      .select({ plan: plans, authorName: users.name })
      .from(plans)
      .innerJoin(users, eq(plans.userId, users.id))
      .where(eq(plans.id, id))
      .limit(1);
    return found ?? null;
  }

  private async authorName(userId: string): Promise<string> {
    const [row] = await this.db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row?.name ?? '';
  }

  private async cards(rows: { plan: PlanRow; authorName: string }[]): Promise<PlanCard[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.plan.id);
    const stops = await this.db
      .select({
        planId: planStops.planId,
        name: planStops.name,
      })
      .from(planStops)
      .where(inArray(planStops.planId, ids))
      .orderBy(asc(planStops.onDate), asc(planStops.position));
    const counts = new Map<string, number>();
    const firstNames = new Map<string, string>();
    for (const stop of stops) {
      counts.set(stop.planId, (counts.get(stop.planId) ?? 0) + 1);
      if (!firstNames.has(stop.planId)) firstNames.set(stop.planId, stop.name);
    }
    return rows.map((row) => ({
      id: row.plan.id,
      title: row.plan.title,
      startsOn: row.plan.startsOn,
      endsOn: row.plan.endsOn,
      stopCount: counts.get(row.plan.id) ?? 0,
      firstStopName: firstNames.get(row.plan.id) ?? null,
      authorName: row.authorName,
      visibility: row.plan.visibility,
      transport: row.plan.transport,
    }));
  }

  private async detail(
    plan: PlanRow,
    authorName: string,
    userId: string | null,
  ): Promise<PlanDetail> {
    const stops = await this.db
      .select()
      .from(planStops)
      .where(eq(planStops.planId, plan.id))
      .orderBy(planStops.onDate, planStops.position);
    return this.toDetail(plan, authorName, stops, userId);
  }

  private toDetail(
    plan: PlanRow,
    authorName: string,
    stops: readonly PlanStopRow[],
    userId: string | null,
  ): PlanDetail {
    const mine = plan.userId === userId;
    const dates = planDays(plan.startsOn, plan.endsOn) ?? [plan.startsOn];
    const byDate = new Map<string, PlanStop[]>();
    for (const stop of stops) {
      const day = byDate.get(stop.onDate) ?? [];
      day.push({
        source: stop.source,
        placeId: stop.placeId,
        name: stop.name,
        kind: stop.kind,
        lat: stop.lat,
        lng: stop.lng,
        ...(stop.imageUrl ? { image: stop.imageUrl } : {}),
      });
      byDate.set(stop.onDate, day);
    }
    return {
      id: plan.id,
      title: plan.title,
      startsOn: plan.startsOn,
      endsOn: plan.endsOn,
      visibility: plan.visibility,
      transport: plan.transport,
      shareToken: mine ? plan.shareToken : null,
      authorName,
      mine,
      days: dates.map((date) => ({ date, stops: byDate.get(date) ?? [] })),
    };
  }
}

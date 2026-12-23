import { PLAN_TRANSPORTS, PLAN_VISIBILITIES } from '@nest-vue/shared';
import {
  date,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { placeKindEnum, placeSourceEnum } from './favorites';
import { users } from './users';

export const planVisibilityEnum = pgEnum('plan_visibility', PLAN_VISIBILITIES);
export const planTransportEnum = pgEnum('plan_transport', PLAN_TRANSPORTS);

/** 회원의 여행 계획. 장소 본문 표는 두지 않는다. */
export const plans = pgTable(
  'plans',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    startsOn: date({ mode: 'string' }).notNull(),
    endsOn: date({ mode: 'string' }).notNull(),
    visibility: planVisibilityEnum().notNull().default('private'),
    transport: planTransportEnum().notNull().default('car'),
    shareToken: text().notNull(),
    createdAt: timestamp({ withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex('plans_share_token').on(table.shareToken),
    index('plans_user_updated_idx').on(table.userId, table.updatedAt),
    index('plans_visibility_updated_idx').on(table.visibility, table.updatedAt),
  ],
);

/** 날짜별 순서. 이름·종류·좌표·그림 주소는 담는 순간 카탈로그에서 복사한다. */
export const planStops = pgTable(
  'plan_stops',
  {
    id: uuid().primaryKey().defaultRandom(),
    planId: uuid()
      .notNull()
      .references(() => plans.id, { onDelete: 'cascade' }),
    onDate: date({ mode: 'string' }).notNull(),
    position: integer().notNull(),
    source: placeSourceEnum().notNull(),
    placeId: text().notNull(),
    name: text().notNull(),
    kind: placeKindEnum().notNull(),
    lat: doublePrecision().notNull(),
    lng: doublePrecision().notNull(),
    imageUrl: text(),
  },
  (table) => [
    uniqueIndex('plan_stops_order').on(table.planId, table.onDate, table.position),
    uniqueIndex('plan_stops_place').on(table.planId, table.onDate, table.source, table.placeId),
    index('plan_stops_plan_idx').on(table.planId),
  ],
);

export type PlanRow = typeof plans.$inferSelect;
export type PlanStopRow = typeof planStops.$inferSelect;

import { sql } from 'drizzle-orm';
import { index, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { placeKindEnum, placeSourceEnum } from './favorites';
import { users } from './users';
import { visits } from './visits';

/** 장소 후기. visitId가 없으면 미인증이고, 있으면 그 도착에 묶인다. */
export const reviews = pgTable(
  'reviews',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: placeSourceEnum().notNull(),
    placeId: text().notNull(),
    name: text().notNull(),
    kind: placeKindEnum().notNull(),
    body: text().notNull(),
    rating: smallint().notNull(),
    visitId: uuid().references(() => visits.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex('reviews_visit_id').on(table.visitId),
    uniqueIndex('reviews_one_unverified')
      .on(table.userId, table.source, table.placeId)
      .where(sql`${table.visitId} is null`),
    index('reviews_place_idx').on(table.source, table.placeId, table.createdAt),
  ],
);

export type ReviewRow = typeof reviews.$inferSelect;

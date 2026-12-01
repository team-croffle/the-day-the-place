import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { placeKindEnum, placeSourceEnum } from './favorites';
import { users } from './users';

/** 회원이 그 장소 근처에서 누른 도착. 좌표는 남기지 않는다. */
export const visits = pgTable(
  'visits',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    source: placeSourceEnum().notNull(),
    placeId: text().notNull(),
    name: text().notNull(),
    kind: placeKindEnum().notNull(),
    visitedAt: timestamp({ withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [
    index('visits_user_place_idx').on(table.userId, table.source, table.placeId, table.visitedAt),
  ],
);

export type VisitRow = typeof visits.$inferSelect;

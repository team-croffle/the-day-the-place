import { boolean, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/** 서울 날짜별 Tour 호출 수와 목록 시도 횟수. */
export const catalogDay = pgTable('catalog_day', {
  day: text().primaryKey(),
  tourCalls: integer().notNull().default(0),
  listAttempts: integer().notNull().default(0),
  tourStopped: boolean().notNull().default(false),
});

/** 마지막 목록 갱신 성공 시각과 그때 쓴 Tour 호출 수. 행은 하나다. */
export const catalogMeta = pgTable('catalog_meta', {
  id: integer().primaryKey(),
  warmedAt: timestamp({ withTimezone: true, mode: 'date' }),
  listCalls: integer().notNull().default(0),
});

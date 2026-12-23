import type { Exhibition, PlaceSummary } from '@nest-vue/shared';

import { mergeExhibitionCatalog } from './catalog-warm-plan';

/** 수집이 03:00(서울)에 끝나므로 그 다음 정각에 갱신한다. */
export const WORKER_HOUR_KST = 4;
export const WORKER_STALE_MS = 24 * 60 * 60 * 1000;
export const WORKER_POLL_MS = 15_000;
/** 목록 갱신이 실패한 뒤 전국 목록을 다시 부르기까지. 10분에서 30분 사이다. */
export const WORKER_FAILURE_WAIT_MS = 15 * 60 * 1000;
export const DETAIL_REFRESH_PER_RUN = 400;
export const DETAIL_ATTEMPTS = 3;
export const DETAIL_GAP_MS = 500;
export const LOCK_TTL_MS = 30_000;
export const LOCK_REFRESH_MS = 10_000;

export function nextWorkerRun(input: {
  now: Date;
  startedAt: Date;
  placesReady: boolean;
  lastSuccess: Date | null;
  listAttempts?: number;
}): { runNow: boolean; waitMs: number } {
  if ((input.listAttempts ?? 0) >= 3) {
    const next = new Date(seoulHour(input.now, WORKER_HOUR_KST).getTime() + WORKER_STALE_MS);
    const waitMs = Math.max(0, next.getTime() - input.now.getTime());
    return { runNow: false, waitMs };
  }
  if (!input.placesReady) {
    return { runNow: true, waitMs: 0 };
  }
  if (input.lastSuccess && input.now.getTime() - input.lastSuccess.getTime() >= WORKER_STALE_MS) {
    return { runNow: true, waitMs: 0 };
  }
  const slot = seoulHour(input.now, WORKER_HOUR_KST);
  const missedToday =
    input.lastSuccess !== null &&
    input.now.getTime() >= slot.getTime() &&
    input.lastSuccess.getTime() < slot.getTime();
  const crossedWhileUp =
    input.lastSuccess === null &&
    input.startedAt.getTime() < slot.getTime() &&
    input.now.getTime() >= slot.getTime();
  if (missedToday || crossedWhileUp) {
    return { runNow: true, waitMs: 0 };
  }
  const next =
    input.now.getTime() < slot.getTime() ? slot : new Date(slot.getTime() + WORKER_STALE_MS);
  return { runNow: false, waitMs: next.getTime() - input.now.getTime() };
}

export function workerSleepMs(waitMs: number): number {
  return Math.min(waitMs, WORKER_POLL_MS);
}

export type WorkerAttempt = 'done' | 'busy' | 'failed';

/** 목록 갱신이 끝나기 전에는 다음 실행 시각으로 넘기지 않는다. */
export function keepWarmRetry(attempt: WorkerAttempt, warmed: boolean): boolean {
  return warmed && attempt !== 'done';
}

/** 목록 갱신 실패만 길게 쉰다. 잠금이 잡혀 있거나 합치기만 실패한 때는 짧게 본다. */
export function workerRetryMs(attempt: WorkerAttempt, warmed: boolean): number {
  if (attempt === 'failed' && warmed) {
    return WORKER_FAILURE_WAIT_MS;
  }
  return WORKER_POLL_MS;
}

/** 없는 상세를 먼저 읽고, 있는 상세는 날짜마다 일부만 다시 읽는다. 목록에서 빠진 번호만 지운다. */
export function planDetailWork(
  placeIds: readonly string[],
  storedIds: readonly string[],
  refreshCount: number,
  dayIndex: number,
): { fetchIds: string[]; deleteIds: string[] } {
  const places = new Set(placeIds);
  const stored = new Set(storedIds);
  const missing = placeIds.filter((id) => !stored.has(id));
  const existing = placeIds.filter((id) => stored.has(id));
  return {
    fetchIds: [...missing, ...rotate(existing, dayIndex, refreshCount)],
    deleteIds: storedIds.filter((id) => !places.has(id)),
  };
}

export function seoulDayIndex(now: Date): number {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / WORKER_STALE_MS);
}

export function isTourRateLimited(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('HTTP 429') || message.includes('LIMITED_NUMBER_OF_SERVICE_REQUESTS');
}

export function retryDetail(attempt: number, error: unknown): boolean {
  return attempt < DETAIL_ATTEMPTS && isTourRateLimited(error);
}

/** 문화 키나 장소 키가 없으면 특별전 키를 건드리지 않는다. */
export function ingestExhibitionPlan(input: {
  culture: readonly Exhibition[] | null;
  places: readonly PlaceSummary[] | null;
  stored: readonly Exhibition[];
}): { action: 'skip' } | { action: 'replace'; rows: Exhibition[] } {
  if (input.culture === null || input.places === null) {
    return { action: 'skip' };
  }
  return {
    action: 'replace',
    rows: mergeExhibitionCatalog(input.stored, input.culture, input.places),
  };
}

function rotate(ids: readonly string[], dayIndex: number, count: number): string[] {
  if (ids.length === 0 || count <= 0) {
    return [];
  }
  const start = ((dayIndex % ids.length) + ids.length) % ids.length;
  const take = Math.min(count, ids.length);
  const picked: string[] = [];
  for (let index = 0; index < take; index += 1) {
    const id = ids[(start + index) % ids.length];
    if (id !== undefined) {
      picked.push(id);
    }
  }
  return picked;
}

function seoulHour(now: Date, hour: number): Date {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
  return new Date(`${date}T${String(hour).padStart(2, '0')}:00:00+09:00`);
}

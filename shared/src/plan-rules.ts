import { PLAN_VISIBILITIES, type PlanVisibility } from './types/plan';

export const MAX_PLAN_DAYS = 14;
export const MAX_STOPS_PER_DAY = 12;
export const MAX_PLAN_TITLE = 80;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 달력 날짜. 없는 날이나 형식이 아니면 null. */
export function parsePlanDate(value: string): number | null {
  const match = DATE_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const date = new Date(utc);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return utc;
}

/** 시작·끝 포함. 끝이 시작보다 앞이거나 14일을 넘으면 null. */
export function planDays(startsOn: string, endsOn: string): string[] | null {
  const start = parsePlanDate(startsOn);
  const end = parsePlanDate(endsOn);
  if (start === null || end === null || end < start) return null;
  const count = Math.round((end - start) / DAY_MS) + 1;
  if (count > MAX_PLAN_DAYS) return null;
  const days: string[] = [];
  for (let index = 0; index < count; index += 1) {
    days.push(new Date(start + index * DAY_MS).toISOString().slice(0, 10));
  }
  return days;
}

export function planTitle(raw: string): string | null {
  const title = raw.trim();
  if (!title || title.length > MAX_PLAN_TITLE) return null;
  return title;
}

export function isPlanVisibility(value: string): value is PlanVisibility {
  return (PLAN_VISIBILITIES as readonly string[]).includes(value);
}

/** 공개 목록에 올릴 계획만 true. 링크 공개는 주소가 있는 사람만 본다. */
export function isListedPlan(visibility: PlanVisibility): boolean {
  return visibility === 'public';
}

/**
 * 만든 사람은 항상 본다. 공개는 누구나, 링크 공개는 토큰 주소로만.
 * 비공개는 만든 사람 외에는 보지 못한다.
 */
export function canReadPlan(input: {
  visibility: PlanVisibility;
  owner: boolean;
  byToken: boolean;
}): boolean {
  if (input.owner) return true;
  if (input.visibility === 'public') return true;
  return input.visibility === 'link' && input.byToken;
}

/** 박물관·유적지이고 좌표가 있을 때만 계획에 담는다. */
export function catalogPlaceForPlan(
  place: {
    kind: string;
    lat: number;
    lng: number;
  } | null,
): boolean {
  if (!place) return false;
  if (place.kind !== 'museum' && place.kind !== 'site') return false;
  return Number.isFinite(place.lat) && Number.isFinite(place.lng);
}

/**
 * 날짜 범위 안의 장소만, 같은 날 같은 장소는 한 번.
 * 하루 12곳을 넘기면 null.
 */
export function groupPlanStops<T extends { date: string; source: string; placeId: string }>(
  dates: readonly string[],
  stops: readonly T[],
): Map<string, T[]> | null {
  const allowed = new Set(dates);
  const seen = new Set<string>();
  const grouped = new Map<string, T[]>(dates.map((date) => [date, []]));
  for (const stop of stops) {
    if (!allowed.has(stop.date)) return null;
    const key = `${stop.date}:${stop.source}:${stop.placeId}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const day = grouped.get(stop.date);
    if (!day || day.length >= MAX_STOPS_PER_DAY) return null;
    day.push(stop);
  }
  return grouped;
}

import { haversineMeters } from './geo';
import {
  PLAN_TRANSPORTS,
  PLAN_VISIBILITIES,
  type PlanTransport,
  type PlanVisibility,
} from './types/plan';

export const MAX_PLAN_DAYS = 14;
export const MAX_STOPS_PER_DAY = 12;
export const MAX_PLAN_TITLE = 80;
/** 지금 지도 가운데 주변에서 한 번에 보여 주는 장소. */
export const PLAN_NEARBY_LIMIT = 36;

/** 지금 지도에 보이는 범위. */
export interface PlanMapBox {
  swLat: number;
  swLng: number;
  neLat: number;
  neLng: number;
}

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

export function isPlanTransport(value: string): value is PlanTransport {
  return (PLAN_TRANSPORTS as readonly string[]).includes(value);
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

/**
 * 지금 지도 안에 있고, 그날에 아직 없는 장소.
 * 가운데에 가까운 순으로, 한 번에 `limit`곳만.
 * 좌표가 없거나 범위가 뒤집히면 빈 배열.
 */
export function nearbyPlanPlaces<
  T extends { source: string; id: string; lat: number; lng: number },
>(
  places: readonly T[],
  box: PlanMapBox,
  taken: ReadonlySet<string>,
  limit = PLAN_NEARBY_LIMIT,
): T[] {
  if (
    !Number.isFinite(box.swLat) ||
    !Number.isFinite(box.swLng) ||
    !Number.isFinite(box.neLat) ||
    !Number.isFinite(box.neLng) ||
    box.swLat > box.neLat ||
    box.swLng > box.neLng ||
    !Number.isFinite(limit) ||
    limit < 1
  ) {
    return [];
  }
  const center = {
    lat: (box.swLat + box.neLat) / 2,
    lng: (box.swLng + box.neLng) / 2,
  };
  const ranked: { place: T; distance: number }[] = [];
  for (const place of places) {
    if (!Number.isFinite(place.lat) || !Number.isFinite(place.lng)) continue;
    if (
      place.lat < box.swLat ||
      place.lat > box.neLat ||
      place.lng < box.swLng ||
      place.lng > box.neLng
    ) {
      continue;
    }
    if (taken.has(`${place.source}:${place.id}`)) continue;
    const distance = haversineMeters(center, place);
    if (!Number.isFinite(distance)) continue;
    ranked.push({ place, distance });
  }
  ranked.sort((a, b) => a.distance - b.distance);
  return ranked.slice(0, limit).map((item) => item.place);
}

const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;

export interface PlanVisitHours {
  /** 휴무 문장으로 그 날을 판별하면 true/false. 문장만으로 모르면 null. */
  closed: boolean | null;
  /** 이용시간 원문. 없으면 null. */
  text: string | null;
}

function mentionsWeekday(line: string, day: string): boolean {
  if (line.includes(`${day}요일`) || line.includes(`${day}요`)) return true;
  return new RegExp(`(?:^|[\\s,·/])${day}(?=$|[\\s,·/])`).test(line);
}

function mentionsMonthDay(line: string, month: number, day: number): boolean {
  return new RegExp(`(?:^|[^0-9])${month}\\s*월\\s*${day}(?![0-9])\\s*일`).test(line);
}

/**
 * 이용시간 문장과 계획 날짜로 그날 휴무인지 본다.
 * `휴무 월요일`은 그 요일만 휴무다. `1월 1일`은 그 달력 날만 휴무다.
 * 휴무 문장이 없으면 null이라 쉬는 날로 단정하지 않는다.
 */
export function planVisitOnDate(hours: string | null | undefined, date: string): PlanVisitHours {
  const text = hours?.trim() ? hours.trim() : null;
  if (!text) return { closed: null, text: null };
  const utc = parsePlanDate(date);
  if (utc === null) return { closed: null, text };
  const when = new Date(utc);
  const weekday = WEEKDAY_KO[when.getUTCDay()] ?? '';
  const lines = text.split('\n');
  const closedAt = lines.findIndex((line) => /휴무|휴관|휴일|정기휴/.test(line));
  if (closedAt === -1) {
    return { closed: /연중무휴/.test(text) ? false : null, text };
  }
  const blob = lines.slice(closedAt).join('\n');
  if (
    mentionsWeekday(blob, weekday) ||
    mentionsMonthDay(blob, when.getUTCMonth() + 1, when.getUTCDate())
  ) {
    return { closed: true, text };
  }
  const anyWeekday = WEEKDAY_KO.some((day) => mentionsWeekday(blob, day));
  return { closed: anyWeekday ? false : null, text };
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

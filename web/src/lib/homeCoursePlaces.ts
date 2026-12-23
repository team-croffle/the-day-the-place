import { placeListImage, type PlaceKind, type PlaceSummary } from '@nest-vue/shared';

export interface HomeCourseLookup {
  query: string;
  kind: PlaceKind;
  regionHint?: string;
}

/** 메인 예시 코스에 쓸 장소를 이름과 지역으로 고른다. 목록 이름은 한국어다. */
export function findHomeCoursePlace(
  places: readonly PlaceSummary[],
  lookup: HomeCourseLookup,
): PlaceSummary | undefined {
  const query = lookup.query.trim();
  if (!query) {
    return undefined;
  }

  const named = places.filter((place) => place.kind === lookup.kind && place.name.includes(query));
  const hinted = lookup.regionHint
    ? named.filter((place) => place.address.includes(lookup.regionHint ?? ''))
    : [];
  const candidates = hinted.length > 0 ? hinted : named;

  let best: PlaceSummary | undefined;
  let bestScore = -1;
  for (const place of candidates) {
    const score = scorePlace(place, query, lookup.regionHint);
    if (score > bestScore) {
      best = place;
      bestScore = score;
    }
  }
  return best;
}

export function homeCourseImage(place: PlaceSummary | undefined): string | undefined {
  return place ? placeListImage(place) : undefined;
}

/** 같은 이름·종류·지역은 한 번만 찾는다. */
export function uniqueHomeCourseLookups(lookups: readonly HomeCourseLookup[]): HomeCourseLookup[] {
  const seen = new Set<string>();
  const unique: HomeCourseLookup[] = [];
  for (const lookup of lookups) {
    const key = `${lookup.kind}\0${lookup.query}\0${lookup.regionHint ?? ''}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(lookup);
  }
  return unique;
}

function scorePlace(place: PlaceSummary, query: string, regionHint?: string): number {
  let score = 0;
  if (place.name === query) {
    score += 100;
  } else if (place.name.startsWith(query) || place.name.endsWith(query)) {
    score += 60;
  } else {
    score += 30;
  }
  if (regionHint && place.address.includes(regionHint)) {
    score += 20;
  }
  if (placeListImage(place)) {
    score += 8;
  }
  score -= Math.min(place.name.length, 40) / 10;
  return score;
}

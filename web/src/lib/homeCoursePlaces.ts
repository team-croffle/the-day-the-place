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

  let best: PlaceSummary | undefined;
  let bestScore = -1;
  for (const place of places) {
    if (place.kind !== lookup.kind || !place.name.includes(query)) {
      continue;
    }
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

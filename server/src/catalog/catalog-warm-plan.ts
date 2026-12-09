import {
  exhibitionRegion,
  type Exhibition,
  type ExhibitionVenue,
  type PlaceSummary,
} from '@nest-vue/shared';

import { omitRowsCoveredByCulture } from '../exhibitions/culture-exhibitions';

/** 전시정보(통합)이 실패했고 어제 특별전 키가 있으면 그 키를 유지한다. */
function keepExhibitionKey(cultureFailed: boolean, exhibitionsKeyExists: boolean): boolean {
  return cultureFailed && exhibitionsKeyExists;
}

export type ExhibitionWritePlan =
  | { action: 'keep'; writePlaces: true }
  | { action: 'replace'; rows: Exhibition[]; writePlaces: true };

/** 특별전을 유지할지 덮어쓸지 정한다. 장소 목록은 어느 쪽이든 저장한다. */
export function exhibitionWritePlan(input: {
  culture: readonly Exhibition[] | null;
  exhibitionsKeyExists: boolean;
  stored: readonly Exhibition[];
  places: readonly PlaceSummary[];
}): ExhibitionWritePlan {
  if (keepExhibitionKey(input.culture === null, input.exhibitionsKeyExists)) {
    return { action: 'keep', writePlaces: true };
  }
  return {
    action: 'replace',
    rows: mergeExhibitionCatalog(input.stored, input.culture ?? [], input.places),
    writePlaces: true,
  };
}

/** 수집 행과 전시정보(통합)을 합치고, 방금 받은 장소 목록으로 지역을 붙인다. */
export function mergeExhibitionCatalog(
  stored: readonly Exhibition[],
  culture: readonly Exhibition[],
  places: readonly PlaceSummary[],
): Exhibition[] {
  const venues: ExhibitionVenue[] = places.map((place) => ({
    source: place.source,
    id: place.id,
    name: place.name,
    address: place.address,
  }));
  return [...omitRowsCoveredByCulture([...stored], [...culture]), ...culture].map((row) =>
    Object.assign(row, { region: exhibitionRegion(row, venues) }),
  );
}

export function formatWarmCounts(result: {
  places: number;
  exhibitions: number;
  exhibitionsKept: boolean;
  details: number;
  kept: number;
}): string {
  const exhibitions = result.exhibitionsKept ? '유지' : `${result.exhibitions}건`;
  return `장소 ${result.places}건, 특별전 ${exhibitions}, 상세 ${result.details}건, 유지 ${result.kept}건`;
}

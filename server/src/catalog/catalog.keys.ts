export const PLACES_KEY = 'catalog:places:korea';
export const EXHIBITIONS_KEY = 'catalog:exhibitions';
export const CULTURE_KEY = 'catalog:culture';
export const WARMED_AT_KEY = 'catalog:warmed-at';
export const CATALOG_LOCK_KEY = 'catalog:lock';
export const MERGE_AGAIN_KEY = 'catalog:merge-again';
export const PLACE_DETAIL_PREFIX = 'catalog:place:tour:';

export function placeDetailKey(id: string): string {
  return `${PLACE_DETAIL_PREFIX}${id}`;
}

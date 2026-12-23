export const PLACES_KEY = 'catalog:places:korea';
export const EXHIBITIONS_KEY = 'catalog:exhibitions';
export const CULTURE_KEY = 'catalog:culture';
export const PLACE_DETAIL_PREFIX = 'catalog:place:tour:';

export function placeDetailKey(id: string): string {
  return `${PLACE_DETAIL_PREFIX}${id}`;
}

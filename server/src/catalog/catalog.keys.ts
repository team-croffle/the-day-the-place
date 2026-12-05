export const PLACES_KEY = 'catalog:places:korea';
export const EXHIBITIONS_KEY = 'catalog:exhibitions';

export function placeDetailKey(id: string): string {
  return `catalog:place:tour:${id}`;
}

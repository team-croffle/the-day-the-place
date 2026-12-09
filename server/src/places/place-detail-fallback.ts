import type { PlaceDetail, PlaceSummary } from '@nest-vue/shared';

/**
 * 저장된 상세가 있으면 그걸 쓴다. 없으면 전국 목록의 요약을 그대로 돌려준다.
 * 국가유산 칸을 만들지 않고, 이 요약을 상세 키에 쓰지 않는다.
 */
export async function readPlaceDetail(
  id: string,
  readDetail: (id: string) => Promise<PlaceDetail | null>,
  readPlaces: () => Promise<readonly PlaceSummary[]>,
): Promise<PlaceDetail | null> {
  const detail = await readDetail(id);
  if (detail) {
    return detail;
  }
  const places = await readPlaces();
  return places.find((place) => place.source === 'tour' && place.id === id) ?? null;
}

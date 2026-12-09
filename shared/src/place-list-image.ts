/** 목록·카드 그림. 작은 사진이 없으면 원본을 쓴다. 상세 큰 사진에는 쓰지 않는다. */
export function placeListImage(place: { image?: string; thumbnail?: string }): string | undefined {
  return place.thumbnail || place.image || undefined;
}

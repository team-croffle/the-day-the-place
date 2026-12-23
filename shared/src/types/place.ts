export const PLACE_SOURCES = ['tour', 'heritage'] as const;
export type PlaceSource = (typeof PLACE_SOURCES)[number];

export const PLACE_KINDS = ['museum', 'site'] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

/** 원천 응답을 맞춘 지도·목록 한 건. kind 는 필수(지도 토글). */
export interface PlaceSummary {
  source: PlaceSource;
  id: string;
  globalId: string;
  kind: PlaceKind;
  name: string;
  lat: number;
  lng: number;
  address: string;
  category: string;
  summary: string;
  hours?: string;
  /** 상세 큰 사진. 원본이 없으면 작은 사진. */
  image?: string;
  /** 목록·카드용 작은 사진. 원본을 이 칸에 넣지 않는다. */
  thumbnail?: string;
}

/** 국가유산 지정 한 줄. 핀이 아니라 그 장소 상세의 목록이다. */
export interface PlaceDesignation {
  id: string;
  name: string;
  kind: string;
}

/** 계획 화면이 읽는 이용시간. 상세를 아직 저장하지 않았으면 `stored`는 false다. */
export interface PlaceHours {
  hours: string | null;
  stored: boolean;
}

export interface PlaceDetail extends PlaceSummary {
  description?: string;
  fee?: string;
  tel?: string;
  /** 장소 사진. 대표 이미지가 맨 앞. 유물 사진이 아니다. */
  images?: string[];
  /** 이름·지역으로 찾은 지정. `null`이면 조회 실패라 빈 목록으로 보지 않는다. */
  designations?: PlaceDesignation[] | null;
}

export interface MapPlacesQuery {
  swLat: number;
  swLng: number;
  neLat: number;
  neLng: number;
}

export type PlaceSourceResult =
  | { ok: true; items: PlaceSummary[] }
  | { ok: false; error: string; items: null };

/** GET /api/places/map — v0.1 은 tour 만 채운다. 실패를 빈 배열로 합치지 않는다. */
export interface MapPlacesResponse {
  tour: PlaceSourceResult;
  heritage: PlaceSourceResult;
}

/** 목록 검색. 시대(`era`)는 Tour에 없어서 아직 받지 않는다. */
export interface PlaceSearchQuery {
  kind: PlaceKind;
  q?: string;
  region?: string;
  category?: string;
  page?: number;
  size?: number;
}

export type PlaceSearchResult =
  | {
      ok: true;
      items: PlaceSummary[];
      page: number;
      size: number;
      total: number;
      totalPages: number;
    }
  | { ok: false; error: string; items: null };

export function toPlaceGlobalId(source: PlaceSource, id: string): string {
  return `${source}:${id}`;
}

export function parsePlaceGlobalId(globalId: string): { source: PlaceSource; id: string } | null {
  const sep = globalId.indexOf(':');
  if (sep <= 0 || sep === globalId.length - 1) {
    return null;
  }
  const source = globalId.slice(0, sep);
  const id = globalId.slice(sep + 1);
  if (source !== 'tour' && source !== 'heritage') {
    return null;
  }
  return { source, id };
}

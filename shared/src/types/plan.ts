import type { PlaceKind, PlaceSource } from './place';

export const PLAN_VISIBILITIES = ['private', 'link', 'public'] as const;
export type PlanVisibility = (typeof PLAN_VISIBILITIES)[number];

export const PLAN_TRANSPORTS = ['car', 'transit', 'walk'] as const;
export type PlanTransport = (typeof PLAN_TRANSPORTS)[number];

/** 계획에 담긴 장소. 본문 표는 없고, 담을 때 카탈로그에서 복사한 값만 있다. */
export interface PlanStop {
  source: PlaceSource;
  placeId: string;
  name: string;
  kind: PlaceKind;
  lat: number;
  lng: number;
  image?: string;
}

export interface PlanDay {
  date: string;
  stops: PlanStop[];
}

export interface PlanDetail {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  visibility: PlanVisibility;
  transport: PlanTransport;
  /** 만든 사람에게만 준다. 링크 공개는 이 토큰 주소로 연다. */
  shareToken: string | null;
  authorName: string;
  mine: boolean;
  days: PlanDay[];
}

export interface PlanCard {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string;
  stopCount: number;
  /** 날짜·순서상 첫 장소 이름. 없으면 null. */
  firstStopName: string | null;
  authorName: string;
  visibility: PlanVisibility;
  transport: PlanTransport;
}

export interface SavePlanPayload {
  title: string;
  startsOn: string;
  endsOn: string;
  visibility: PlanVisibility;
  transport: PlanTransport;
}

export interface SavePlanStopPayload {
  date: string;
  source: PlaceSource;
  placeId: string;
}

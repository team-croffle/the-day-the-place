import type { PlaceKind, PlaceSource } from './place';

/** 도착으로 인정하는 거리와 위치 오차. 둘 다 이 값 안이어야 한다. */
export const ARRIVAL_RADIUS_M = 200;
/** 같은 장소의 이전 도착 이후 새 방문으로 치는 간격. */
export const VISIT_COOLDOWN_MS = 12 * 60 * 60 * 1000;
export const REVIEW_BODY_MAX = 1000;
export const REVIEW_RATING_MIN = 1;
export const REVIEW_RATING_MAX = 5;

export type ArrivalRejectReason = 'accuracy' | 'distance' | 'too_soon';
export type ReviewRejectReason = 'visit' | 'duplicate' | 'unverified' | 'body' | 'rating';

export interface VisitItem {
  id: string;
  source: PlaceSource;
  placeId: string;
  name: string;
  kind: PlaceKind;
  visitedAt: string;
  reviewId: string | null;
}

export interface CheckInPayload {
  source: PlaceSource;
  placeId: string;
  lat: number;
  lng: number;
  accuracy: number;
}

export interface ReviewItem {
  id: string;
  source: PlaceSource;
  placeId: string;
  name: string;
  kind: PlaceKind;
  body: string;
  rating: number;
  visitId: string | null;
  authorName: string;
  mine: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SaveReviewPayload {
  source: PlaceSource;
  placeId: string;
  name: string;
  kind: PlaceKind;
  body: string;
  rating: number;
  visitId?: string | null;
}

export interface UpdateReviewPayload {
  body: string;
  rating: number;
}

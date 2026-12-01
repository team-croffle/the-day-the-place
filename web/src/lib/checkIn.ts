import {
  API_ROUTES,
  type CheckInPayload,
  type PlaceSource,
  type VisitItem,
} from '@nest-vue/shared';

import { apiFetch } from '@/composables/useApi';

const REVIEW_REASONS = [
  'accuracy',
  'distance',
  'too_soon',
  'place',
  'body',
  'rating',
  'visit',
  'duplicate',
  'unverified',
] as const;

export function reviewReasonKey(message: string): string {
  return REVIEW_REASONS.includes(message as (typeof REVIEW_REASONS)[number])
    ? `places.reviewError.${message}`
    : 'places.reviewError.unknown';
}

function readPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });
  });
}

/** 지금 위치를 읽어 그 장소의 도착을 서버에 남긴다. 장소 좌표는 보내지 않는다. */
export async function submitCheckIn(place: {
  source: PlaceSource;
  id: string;
}): Promise<VisitItem> {
  const position = await readPosition();
  const body: CheckInPayload = {
    source: place.source,
    placeId: place.id,
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : 1_000_000,
  };
  return apiFetch<VisitItem>(`/${API_ROUTES.VISITS}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

import { ARRIVAL_RADIUS_M, VISIT_COOLDOWN_MS, type ArrivalRejectReason } from '@nest-vue/shared';

export interface GeoPoint {
  lat: number;
  lng: number;
}

function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineMeters(from: GeoPoint, to: GeoPoint): number {
  const earthM = 6_371_000;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function arrivalAllowed(input: {
  user: GeoPoint;
  accuracyM: number;
  place: GeoPoint;
  lastVisitedAt: Date | null;
  now: Date;
}): { ok: true } | { ok: false; reason: ArrivalRejectReason } {
  if (
    !Number.isFinite(input.accuracyM) ||
    input.accuracyM < 0 ||
    input.accuracyM > ARRIVAL_RADIUS_M
  ) {
    return { ok: false, reason: 'accuracy' };
  }
  const distance = haversineMeters(input.user, input.place);
  if (!Number.isFinite(distance) || distance > ARRIVAL_RADIUS_M) {
    return { ok: false, reason: 'distance' };
  }
  if (
    input.lastVisitedAt &&
    input.now.getTime() - input.lastVisitedAt.getTime() < VISIT_COOLDOWN_MS
  ) {
    return { ok: false, reason: 'too_soon' };
  }
  return { ok: true };
}

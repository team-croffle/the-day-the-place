import {
  ARRIVAL_RADIUS_M,
  haversineMeters,
  VISIT_COOLDOWN_MS,
  type ArrivalRejectReason,
  type GeoPoint,
} from '@nest-vue/shared';

export { haversineMeters, type GeoPoint };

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

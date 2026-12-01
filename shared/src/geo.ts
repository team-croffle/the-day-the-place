export interface GeoPoint {
  lat: number;
  lng: number;
}

const METERS_PER_LAT = 111_320;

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

/** 오차가 반경 안일 때, 그 반경 안의 가장 가까운 장소. 없으면 null. */
export function nearestArrivalPlace<T extends GeoPoint>(
  fix: GeoPoint & { accuracyM: number },
  places: readonly T[],
  radiusM: number,
): T | null {
  if (
    !Number.isFinite(fix.lat) ||
    !Number.isFinite(fix.lng) ||
    !Number.isFinite(fix.accuracyM) ||
    fix.accuracyM < 0 ||
    fix.accuracyM > radiusM ||
    !Number.isFinite(radiusM) ||
    radiusM < 0
  ) {
    return null;
  }
  const latPad = radiusM / METERS_PER_LAT;
  const cos = Math.cos(toRad(fix.lat));
  const lngPad = cos === 0 ? Number.POSITIVE_INFINITY : radiusM / (METERS_PER_LAT * Math.abs(cos));
  let best: T | null = null;
  let bestDistance = radiusM;
  for (const place of places) {
    if (
      place.lat < fix.lat - latPad ||
      place.lat > fix.lat + latPad ||
      place.lng < fix.lng - lngPad ||
      place.lng > fix.lng + lngPad
    ) {
      continue;
    }
    const distance = haversineMeters(fix, place);
    if (!Number.isFinite(distance) || distance > bestDistance) {
      continue;
    }
    best = place;
    bestDistance = distance;
  }
  return best;
}

import { ARRIVAL_RADIUS_M, VISIT_COOLDOWN_MS } from '@nest-vue/shared';

import { arrivalAllowed, haversineMeters } from './visit-rules';

const place = { lat: 37.5665, lng: 126.978 };

describe('haversineMeters', () => {
  it('같은 점은 0이다', () => {
    expect(haversineMeters(place, place)).toBe(0);
  });

  it('위도 200m는 반경 안이다', () => {
    const north = { lat: place.lat + 200 / 111_320, lng: place.lng };
    expect(haversineMeters(place, north)).toBeGreaterThan(190);
    expect(haversineMeters(place, north)).toBeLessThan(210);
  });
});

describe('arrivalAllowed', () => {
  const now = new Date('2026-12-02T12:00:00.000Z');

  it('오차가 200m를 넘으면 거절한다', () => {
    expect(
      arrivalAllowed({
        user: place,
        accuracyM: ARRIVAL_RADIUS_M + 1,
        place,
        lastVisitedAt: null,
        now,
      }),
    ).toEqual({ ok: false, reason: 'accuracy' });
  });

  it('장소에서 200m보다 멀면 거절한다', () => {
    expect(
      arrivalAllowed({
        user: { lat: place.lat + 500 / 111_320, lng: place.lng },
        accuracyM: 20,
        place,
        lastVisitedAt: null,
        now,
      }),
    ).toEqual({ ok: false, reason: 'distance' });
  });

  it('24시간이 지나지 않은 같은 장소는 새 방문이 아니다', () => {
    expect(VISIT_COOLDOWN_MS).toBe(24 * 60 * 60 * 1000);
    expect(
      arrivalAllowed({
        user: place,
        accuracyM: 20,
        place,
        lastVisitedAt: new Date(now.getTime() - VISIT_COOLDOWN_MS + 1),
        now,
      }),
    ).toEqual({ ok: false, reason: 'too_soon' });
  });

  it('24시간이 지난 가까운 위치는 통과한다', () => {
    expect(
      arrivalAllowed({
        user: place,
        accuracyM: ARRIVAL_RADIUS_M,
        place,
        lastVisitedAt: new Date(now.getTime() - VISIT_COOLDOWN_MS),
        now,
      }),
    ).toEqual({ ok: true });
  });
});

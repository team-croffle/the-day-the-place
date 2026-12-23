import {
  canReadPlan,
  catalogPlaceForPlan,
  groupPlanStops,
  isListedPlan,
  nearbyPlanPlaces,
  planDays,
  isPlanTransport,
  planTitle,
  planVisitOnDate,
} from '@nest-vue/shared';

describe('planDays', () => {
  it('시작과 끝을 포함하고 달력에 없는 날과 14일 초과는 거절한다', () => {
    expect(planDays('2026-11-28', '2026-11-29')).toEqual(['2026-11-28', '2026-11-29']);
    expect(planDays('2026-11-28', '2026-11-28')).toEqual(['2026-11-28']);
    expect(planDays('2026-02-29', '2026-03-01')).toBeNull();
    expect(planDays('2026-11-29', '2026-11-28')).toBeNull();
    expect(planDays('2026-11-01', '2026-11-15')).toBeNull();
  });
});

describe('planTitle', () => {
  it('앞뒤 공백을 빼고 빈 제목과 80자를 넘는 제목은 거절한다', () => {
    expect(planTitle('  경주 1박 2일  ')).toBe('경주 1박 2일');
    expect(planTitle('   ')).toBeNull();
    expect(planTitle('가'.repeat(81))).toBeNull();
  });
});

describe('canReadPlan', () => {
  it('만든 사람은 항상 보고, 공개는 누구나, 링크는 토큰이 있을 때만 본다', () => {
    expect(canReadPlan({ visibility: 'private', owner: true, byToken: false })).toBe(true);
    expect(canReadPlan({ visibility: 'private', owner: false, byToken: true })).toBe(false);
    expect(canReadPlan({ visibility: 'public', owner: false, byToken: false })).toBe(true);
    expect(canReadPlan({ visibility: 'link', owner: false, byToken: false })).toBe(false);
    expect(canReadPlan({ visibility: 'link', owner: false, byToken: true })).toBe(true);
  });
});

describe('isListedPlan', () => {
  it('공개 목록에는 공개 계획만 올린다', () => {
    expect(isListedPlan('public')).toBe(true);
    expect(isListedPlan('link')).toBe(false);
    expect(isListedPlan('private')).toBe(false);
  });
});

describe('isPlanTransport', () => {
  it('자동차·대중교통·도보만 받는다', () => {
    expect(isPlanTransport('car')).toBe(true);
    expect(isPlanTransport('transit')).toBe(true);
    expect(isPlanTransport('walk')).toBe(true);
    expect(isPlanTransport('bike')).toBe(false);
  });
});

describe('catalogPlaceForPlan', () => {
  it('박물관·유적지이고 좌표가 있을 때만 담는다', () => {
    expect(catalogPlaceForPlan({ kind: 'museum', lat: 35.8, lng: 129.2 })).toBe(true);
    expect(catalogPlaceForPlan({ kind: 'site', lat: 35.8, lng: 129.2 })).toBe(true);
    expect(catalogPlaceForPlan({ kind: 'gallery', lat: 35.8, lng: 129.2 })).toBe(false);
    expect(catalogPlaceForPlan({ kind: 'museum', lat: Number.NaN, lng: 129.2 })).toBe(false);
    expect(catalogPlaceForPlan(null)).toBe(false);
  });
});

describe('groupPlanStops', () => {
  it('범위 밖, 같은 날 중복, 하루 12곳 초과는 거절하고 순서는 유지한다', () => {
    const dates = ['2026-11-28', '2026-11-29'];
    expect(
      groupPlanStops(dates, [
        { date: '2026-11-28', source: 'tour', placeId: '1' },
        { date: '2026-11-29', source: 'tour', placeId: '1' },
      ])?.get('2026-11-29'),
    ).toEqual([{ date: '2026-11-29', source: 'tour', placeId: '1' }]);
    expect(
      groupPlanStops(dates, [
        { date: '2026-11-28', source: 'tour', placeId: '1' },
        { date: '2026-11-28', source: 'tour', placeId: '1' },
      ]),
    ).toBeNull();
    expect(
      groupPlanStops(dates, [{ date: '2026-11-30', source: 'tour', placeId: '1' }]),
    ).toBeNull();
    expect(
      groupPlanStops(
        ['2026-11-28'],
        Array.from({ length: 13 }, (_, index) => ({
          date: '2026-11-28',
          source: 'tour',
          placeId: String(index),
        })),
      ),
    ).toBeNull();
  });
});

describe('nearbyPlanPlaces', () => {
  const box = { swLat: 37.4, swLng: 126.8, neLat: 37.7, neLng: 127.2 };
  const places = [
    { source: 'tour', id: 'far', lat: 35.1, lng: 129.0 },
    { source: 'tour', id: 'edge', lat: 37.45, lng: 126.9 },
    { source: 'tour', id: 'center', lat: 37.55, lng: 127.0 },
    { source: 'tour', id: 'bad', lat: Number.NaN, lng: 127 },
  ];

  it('지도 한가운데에 가까운 순으로, 그날에 담긴 곳과 화면 밖은 빼다', () => {
    expect(nearbyPlanPlaces(places, box, new Set()).map((place) => place.id)).toEqual([
      'center',
      'edge',
    ]);
    expect(
      nearbyPlanPlaces(places, box, new Set(['tour:center'])).map((place) => place.id),
    ).toEqual(['edge']);
    expect(nearbyPlanPlaces(places, box, new Set(), 1)).toHaveLength(1);
    expect(nearbyPlanPlaces(places, { ...box, swLat: 40 }, new Set())).toEqual([]);
  });
});

describe('planVisitOnDate', () => {
  const hours = '10:00-18:00\n휴무 월요일';

  it('휴무 요일과 적힌 달력 날만 쉬는 날로 본다', () => {
    expect(planVisitOnDate(hours, '2026-12-14')).toMatchObject({ closed: true });
    expect(planVisitOnDate(hours, '2026-12-16')).toMatchObject({ closed: false, text: hours });
    expect(planVisitOnDate('10:00-18:00', '2026-12-14')).toEqual({
      closed: null,
      text: '10:00-18:00',
    });
    expect(planVisitOnDate('휴무 1월 1일', '2026-01-01').closed).toBe(true);
    expect(planVisitOnDate('휴무 1월 1일', '2026-01-02').closed).toBeNull();
    expect(planVisitOnDate('휴무 1월 21일', '2026-01-01').closed).toBeNull();
    expect(planVisitOnDate('휴무 1월 21일', '2026-01-21').closed).toBe(true);
    expect(planVisitOnDate('10:00-18:00\n휴무 월요일\n1월 1일', '2026-01-01').closed).toBe(true);
    expect(planVisitOnDate('휴무 설날', '2026-12-14').closed).toBeNull();
    expect(planVisitOnDate('연중무휴', '2026-12-14').closed).toBe(false);
    expect(planVisitOnDate('  ', '2026-12-14')).toEqual({ closed: null, text: null });
  });
});

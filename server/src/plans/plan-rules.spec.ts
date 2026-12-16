import {
  canReadPlan,
  catalogPlaceForPlan,
  groupPlanStops,
  isListedPlan,
  planDays,
  planTitle,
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

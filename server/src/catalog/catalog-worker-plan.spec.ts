import type { Exhibition, PlaceSummary } from '@nest-vue/shared';

import {
  DETAIL_ATTEMPTS,
  ingestExhibitionPlan,
  nextWorkerRun,
  planDetailWork,
  retryDetail,
  keepWarmRetry,
  workerRetryMs,
  workerSleepMs,
} from './catalog-worker-plan';

const place: PlaceSummary = {
  source: 'tour',
  id: '129703',
  globalId: 'tour:129703',
  kind: 'museum',
  name: '국립중앙박물관',
  lat: 37.52,
  lng: 126.98,
  address: '서울특별시 용산구',
  category: '박물관',
  summary: '',
};

function exhibition(title: string): Exhibition {
  return {
    id: title,
    title,
    startsOn: '2026-01-01',
    endsOn: '2026-12-31',
    status: 'ongoing',
    placeSource: 'tour',
    placeId: place.id,
    placeName: place.name,
    summary: '',
    imageUrl: null,
    sourceUrl: null,
  };
}

describe('nextWorkerRun', () => {
  const afternoon = new Date('2026-12-09T01:00:00.000Z');

  it('마지막 성공이 없으면 바로 채운다', () => {
    expect(
      nextWorkerRun({
        now: afternoon,
        lastSuccess: null,
      }).runNow,
    ).toBe(true);
  });

  it('마지막 성공이 하루보다 오래되면 바로 채운다', () => {
    const lastSuccess = new Date(afternoon.getTime() - 25 * 60 * 60 * 1000);
    expect(
      nextWorkerRun({
        now: afternoon,
        lastSuccess,
      }).runNow,
    ).toBe(true);
  });

  it('오늘 성공한 기록이 있으면 다음 4시까지 기다린다', () => {
    const lastSuccess = new Date('2026-12-08T19:30:00.000Z');
    const decision = nextWorkerRun({
      now: afternoon,
      lastSuccess,
    });
    expect(decision.runNow).toBe(false);
    expect(decision.waitMs).toBe(18 * 60 * 60 * 1000);
  });

  it('목록을 하루 3번 시도했으면 다음 4시까지 기다린다', () => {
    const decision = nextWorkerRun({
      now: afternoon,
      lastSuccess: null,
      listAttempts: 3,
    });
    expect(decision.runNow).toBe(false);
  });

  it('오늘 4시 전에 성공한 기록이 있고 4시가 지났으면 바로 채운다', () => {
    const lastSuccess = new Date('2026-12-08T18:00:00.000Z');
    expect(
      nextWorkerRun({
        now: afternoon,
        lastSuccess,
      }).runNow,
    ).toBe(true);
  });
});

describe('planDetailWork', () => {
  it('없는 상세를 먼저 읽고, 이번 차례가 아닌 상세는 지우지 않는다', () => {
    const plan = planDetailWork(['m', 'a', 'b'], ['a', 'b', 'gone'], 1, 0);
    expect(plan.fetchIds).toEqual(['m', 'a']);
    expect(plan.deleteIds).toEqual(['gone']);
  });

  it('있는 상세는 날짜마다 시작 위치가 바뀐다', () => {
    expect(planDetailWork(['a', 'b', 'c'], ['a', 'b', 'c'], 1, 1).fetchIds).toEqual(['b']);
  });
});

describe('retryDetail', () => {
  const limited = new Error('TourAPI HTTP 429: LIMITED_NUMBER_OF_SERVICE_REQUESTS_PER_SECOND');

  it('초당 제한은 정한 횟수까지만 다시 시도한다', () => {
    expect(retryDetail(1, limited)).toBe(true);
    expect(retryDetail(DETAIL_ATTEMPTS, limited)).toBe(false);
    expect(retryDetail(1, new Error('TourAPI HTTP 500'))).toBe(false);
  });
});

describe('ingestExhibitionPlan', () => {
  it('문화 키나 장소 키가 없으면 특별전을 덮어쓰지 않는다', () => {
    expect(
      ingestExhibitionPlan({ culture: null, places: [place], stored: [exhibition('전시')] }).action,
    ).toBe('skip');
    expect(
      ingestExhibitionPlan({
        culture: [exhibition('통합')],
        places: null,
        stored: [],
      }).action,
    ).toBe('skip');
  });

  it('둘 다 있으면 수집 행과 문화 행을 합친다', () => {
    expect(
      ingestExhibitionPlan({
        culture: [exhibition('통합')],
        places: [place],
        stored: [exhibition('수집')],
      }),
    ).toEqual({
      action: 'replace',
      rows: [
        expect.objectContaining({ title: '수집' }),
        expect.objectContaining({ title: '통합' }),
      ],
    });
  });
});

describe('workerSleepMs', () => {
  it('다음 갱신 시각까지 그대로 쉰다', () => {
    expect(workerSleepMs(60 * 60 * 1000)).toBe(60 * 60 * 1000);
  });
});

describe('workerRetryMs', () => {
  it('목록 갱신이 실패하면 15분 뒤에 다시 시도한다', () => {
    const wait = workerRetryMs('failed', true);
    expect(wait).toBe(15 * 60 * 1000);
    expect(wait).toBeGreaterThanOrEqual(10 * 60 * 1000);
    expect(wait).toBeLessThanOrEqual(30 * 60 * 1000);
  });

  it('잠금을 못 잡으면 15초만 기다린다', () => {
    expect(workerRetryMs('busy', true)).toBe(15_000);
  });

  it('합치기만 실패하면 15초 뒤에 다시 본다', () => {
    expect(workerRetryMs('failed', false)).toBe(15_000);
  });

  it('목록 갱신이 끝나기 전에는 다음 시각으로 넘기지 않는다', () => {
    expect(keepWarmRetry('failed', true)).toBe(true);
    expect(keepWarmRetry('busy', true)).toBe(true);
    expect(keepWarmRetry('done', true)).toBe(false);
    expect(keepWarmRetry('failed', false)).toBe(false);
  });
});

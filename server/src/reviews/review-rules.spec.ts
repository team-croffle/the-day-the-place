import { REVIEW_BODY_MAX } from '@nest-vue/shared';

import { normalizeRating, normalizeReviewBody, reviewCreateDecision } from './review-rules';

const openVisit = {
  visitId: 'visit-1',
  visitFound: true,
  visitOwned: true,
  visitSamePlace: true,
  visitHasReview: false,
  unverifiedExists: false,
};

describe('normalizeReviewBody', () => {
  it('앞뒤 공백을 빼고 빈 글과 1000자 초과는 거절한다', () => {
    expect(normalizeReviewBody('  좋았다  ')).toBe('좋았다');
    expect(normalizeReviewBody('   ')).toBeNull();
    expect(normalizeReviewBody('가'.repeat(REVIEW_BODY_MAX))).toHaveLength(REVIEW_BODY_MAX);
    expect(normalizeReviewBody('가'.repeat(REVIEW_BODY_MAX + 1))).toBeNull();
  });
});

describe('normalizeRating', () => {
  it('1점부터 5점까지의 정수만 받는다', () => {
    expect(normalizeRating(1)).toBe(1);
    expect(normalizeRating(5)).toBe(5);
    expect(normalizeRating(0)).toBeNull();
    expect(normalizeRating(6)).toBeNull();
    expect(normalizeRating(1.5)).toBeNull();
  });
});

describe('reviewCreateDecision', () => {
  it('내 방문이고 아직 후기가 없으면 통과한다', () => {
    expect(reviewCreateDecision(openVisit)).toEqual({ ok: true });
  });

  it('다른 사람의 방문이나 다른 장소면 거절한다', () => {
    expect(reviewCreateDecision({ ...openVisit, visitOwned: false })).toEqual({
      ok: false,
      reason: 'visit',
    });
    expect(reviewCreateDecision({ ...openVisit, visitSamePlace: false })).toEqual({
      ok: false,
      reason: 'visit',
    });
    expect(reviewCreateDecision({ ...openVisit, visitFound: false })).toEqual({
      ok: false,
      reason: 'visit',
    });
  });

  it('한 방문에는 후기 하나만 붙인다', () => {
    expect(reviewCreateDecision({ ...openVisit, visitHasReview: true })).toEqual({
      ok: false,
      reason: 'duplicate',
    });
  });

  it('도착 없는 후기는 장소당 하나다', () => {
    expect(
      reviewCreateDecision({
        ...openVisit,
        visitId: null,
        unverifiedExists: false,
      }),
    ).toEqual({ ok: true });
    expect(
      reviewCreateDecision({
        ...openVisit,
        visitId: null,
        unverifiedExists: true,
      }),
    ).toEqual({ ok: false, reason: 'unverified' });
  });
});

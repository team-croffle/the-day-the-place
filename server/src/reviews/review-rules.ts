import {
  REVIEW_BODY_MAX,
  REVIEW_PAGE_SIZE,
  REVIEW_RATING_MAX,
  REVIEW_RATING_MIN,
  type ReviewRejectReason,
} from '@nest-vue/shared';

export function normalizeReviewBody(raw: string): string | null {
  const body = raw.trim();
  if (body.length < 1 || body.length > REVIEW_BODY_MAX) return null;
  return body;
}

export function normalizeRating(value: number): number | null {
  if (!Number.isInteger(value) || value < REVIEW_RATING_MIN || value > REVIEW_RATING_MAX) {
    return null;
  }
  return value;
}

export function reviewCreateDecision(input: {
  visitId: string | null;
  visitFound: boolean;
  visitOwned: boolean;
  visitSamePlace: boolean;
  visitHasReview: boolean;
  unverifiedExists: boolean;
}): { ok: true } | { ok: false; reason: Exclude<ReviewRejectReason, 'body'> } {
  if (input.visitId) {
    if (!input.visitFound || !input.visitOwned || !input.visitSamePlace) {
      return { ok: false, reason: 'visit' };
    }
    if (input.visitHasReview) return { ok: false, reason: 'duplicate' };
    return { ok: true };
  }
  if (input.unverifiedExists) return { ok: false, reason: 'unverified' };
  return { ok: true };
}

/** 요청 페이지를 전체 건수 안으로 당기고, 그 페이지의 시작 위치를 돌려준다. */
export function reviewListWindow(
  total: number,
  requestedPage: number,
  size = REVIEW_PAGE_SIZE,
): { page: number; totalPages: number; offset: number } {
  const safeTotal = Number.isInteger(total) && total > 0 ? total : 0;
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / size);
  const raw = Number.isInteger(requestedPage) ? requestedPage : 1;
  const page = totalPages === 0 ? 1 : Math.min(Math.max(1, raw), totalPages);
  return { page, totalPages, offset: (page - 1) * size };
}

/** 후기가 없으면 평점을 만들지 않는다. 있는 후기의 합으로만 평균을 낸다. */
export function reviewAverage(sum: number, count: number): number | null {
  if (!Number.isFinite(sum) || !Number.isInteger(count) || count < 1) return null;
  return sum / count;
}

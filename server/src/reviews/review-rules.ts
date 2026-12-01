import {
  REVIEW_BODY_MAX,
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

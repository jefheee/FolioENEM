export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface ReviewState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export interface NextReview extends ReviewState {
  nextReviewAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_INTERVAL_DAYS = 365;

const RATING_TO_QUALITY: Record<ReviewRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

export function computeNextReview(
  state: ReviewState,
  rating: ReviewRating,
  now: Date = new Date(),
): NextReview {
  const q = RATING_TO_QUALITY[rating];
  let { easeFactor, intervalDays, repetitions } = state;

  if (q < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) {
      intervalDays = rating === 'hard' ? 1 : rating === 'easy' ? 4 : 1;
    } else if (repetitions === 2) {
      intervalDays = rating === 'hard' ? 4 : rating === 'easy' ? 8 : 6;
    } else {
      const multiplier = rating === 'hard' ? 1.2 : rating === 'easy' ? easeFactor * 1.3 : easeFactor;
      intervalDays = Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(intervalDays * multiplier)));
    }
  }

  easeFactor = Math.max(
    1.3,
    Math.min(4.0, Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2))),
  );

  return {
    easeFactor,
    intervalDays,
    repetitions,
    nextReviewAt: new Date(now.getTime() + intervalDays * DAY_MS),
  };
}

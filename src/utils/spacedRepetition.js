import { formatLocalDate, getLocalDateStr } from './analytics.js';

/**
 * Four-stage spaced-repetition cadence (AlgoLog's original intervals).
 *
 * Stage 1 → +1 day   (24 hours)
 * Stage 2 → +7 days  (1 week)
 * Stage 3 → +14 days (2 weeks)
 * Stage 4 → +30 days (1 month), then graduates to Mastered
 *
 * UPDATED: Backlog system removed. All problems start in Stage 1 immediately.
 * Historical problems with past dates are treated as overdue Stage 1 problems.
 */
export const REVIEW_STAGES = [
  {
    stage: 0,
    key: '24h',
    title: 'Stage 1 · 24 Hours',
    tabLabel: '24h',
    subtitle: 'Lock in the pattern while it is still fresh',
    intervalDays: 1,
    badge: '24h',
    accent: '#2EA043',
  },
  {
    stage: 1,
    key: '1w',
    title: 'Stage 2 · 1 Week',
    tabLabel: '1 Week',
    subtitle: 'Short interval — beat the first forgetting dip',
    intervalDays: 7,
    badge: '1w',
    accent: '#D29922',
  },
  {
    stage: 2,
    key: '2w',
    title: 'Stage 3 · 2 Weeks',
    tabLabel: '2 Weeks',
    subtitle: 'Two-week check — confirm the pattern is sticking',
    intervalDays: 14,
    badge: '2w',
    accent: '#388BFD',
  },
  {
    stage: 3,
    key: '1m',
    title: 'Stage 4 · 1 Month',
    tabLabel: '1 Month',
    subtitle: 'Final checkpoint — graduate to Mastered',
    intervalDays: 30,
    badge: '1m',
    accent: '#A371F7',
  },
];

/** reviewStage value that means a problem has graduated out of the queue. */
export const MASTERED_STAGE = REVIEW_STAGES.length;

/**
 * Platforms that never enter spaced repetition. Codeforces problems stay fully
 * available under Problems / Dashboard / Calendar with their Practice button,
 * they simply never consume a review slot.
 */
export const REVIEW_EXCLUDED_PLATFORMS = ['codeforces'];

export function isReviewableProblem(problem) {
  if (!problem) return false;
  const platform = String(problem.platform || '').trim().toLowerCase();
  return !REVIEW_EXCLUDED_PLATFORMS.includes(platform);
}

export const DAILY_CAP_DEFAULT = 5;
export const DAILY_CAP_MIN = 3;
export const DAILY_CAP_MAX = 15;

export const REVIEW_RATINGS = {
  AGAIN: 'again',
  GOOD: 'good',
  EASY: 'easy',
};

export function normalizeDailyCap(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return DAILY_CAP_DEFAULT;
  return Math.min(DAILY_CAP_MAX, Math.max(DAILY_CAP_MIN, n));
}

export function addDaysToDateStr(dateStr, days) {
  const safeBase = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? dateStr : getLocalDateStr(0);
  const base = new Date(`${safeBase}T12:00:00`);
  base.setDate(base.getDate() + days);
  return formatLocalDate(base);
}

export function getTodayStr() {
  return getLocalDateStr(0);
}

function normalizeDateStr(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : '';
}

/**
 * Resolves a problem into one of three queue states:
 *
 *  - `scheduled` — actively in stages 1–4 with a next review date.
 *  - `backlog`   — unreviewed historical problem waiting to be dripped in.
 *  - `mastered`  — graduated out of the active queue.
 *
 * UPDATED: Backlog removed. All problems are either scheduled or mastered.
 */
export function getProblemReviewState(problem) {
  const todayStr = getTodayStr();
  const solvedAt = normalizeDateStr(problem?.solvedAt) || todayStr;
  const reviewCount = Math.max(0, Number(problem?.reviewCount) || 0);
  const rawStage = Number(problem?.reviewStage);
  const storedStage = Number.isFinite(rawStage)
    ? Math.max(0, Math.min(MASTERED_STAGE, Math.floor(rawStage)))
    : 0;
  const lastReviewedAt = normalizeDateStr(problem?.lastReviewedAt) || null;
  const explicitState = problem?.reviewState;

  const isMastered =
    explicitState === 'mastered' ||
    problem?.mastered === true ||
    storedStage >= MASTERED_STAGE;

  if (isMastered) {
    return {
      status: 'mastered',
      reviewStage: MASTERED_STAGE,
      nextReviewDate: null,
      reviewCount,
      lastReviewedAt,
      isDue: false,
      isReviewedToday: lastReviewedAt === todayStr,
    };
  }

  const nextReviewDate = normalizeDateStr(problem?.nextReviewDate);
  const explicitlyScheduled = explicitState === 'active' || explicitState === 'scheduled';

  // Older rows may only carry a legacy reviewDates array.
  if (!nextReviewDate && !explicitState && Array.isArray(problem?.reviewDates)) {
    const legacyDates = problem.reviewDates.map(normalizeDateStr).filter(Boolean).sort();
    if (legacyDates.length > 0) {
      const completedCount = Math.max(0, 4 - legacyDates.length);
      const stage = Math.min(MASTERED_STAGE - 1, completedCount);
      return {
        status: 'scheduled',
        reviewStage: stage,
        nextReviewDate: legacyDates[0],
        reviewCount: Math.max(reviewCount, completedCount),
        lastReviewedAt,
        isDue: legacyDates[0] <= todayStr,
        isReviewedToday: lastReviewedAt === todayStr,
      };
    }
  }

  // Default: treat all problems as scheduled
  const effectiveNextReviewDate = nextReviewDate || addDaysToDateStr(solvedAt, 1);
  const isDue = effectiveNextReviewDate <= todayStr;

  return {
    status: 'scheduled',
    reviewStage: storedStage,
    nextReviewDate: effectiveNextReviewDate,
    reviewCount,
    lastReviewedAt,
    isDue,
    isReviewedToday: lastReviewedAt === todayStr,
  };
}

/**
 * Backwards-compatible accessor used by the calendar and older call sites.
 */
export function getProblemRevisionState(problem) {
  const state = getProblemReviewState(problem);
  return {
    reviewStage: state.reviewStage,
    nextReviewDate: state.nextReviewDate,
    reviewCount: state.reviewCount,
    status: state.status,
    isDue: state.isDue,
    lastReviewedAt: state.lastReviewedAt,
  };
}

/**
 * Buckets every reviewable problem by the stage it currently sits in, so the
 * Revision Hub can show live counts per stage while the daily cap still limits
 * what is actually due today.
 */
export function getReviewStageBuckets(problems = [], options = {}) {
  const todayStr = options.today || getTodayStr();
  const stages = REVIEW_STAGES.map((meta) => ({ ...meta, count: 0, problems: [] }));
  const mastered = { count: 0, problems: [] };

  for (const problem of problems) {
    if (!isReviewableProblem(problem)) continue;
    const state = getProblemReviewState(problem);
    const row = { ...problem, ...state };

    if (state.status === 'mastered') {
      mastered.count += 1;
      mastered.problems.push(row);
    } else {
      const index = Math.min(stages.length - 1, Math.max(0, state.reviewStage));
      stages[index].count += 1;
      stages[index].problems.push(row);
    }
  }

  stages.forEach((stage) => stage.problems.sort(compareNewest));
  mastered.problems.sort(compareNewest);

  return {
    todayStr,
    stages,
    mastered,
    scheduledCount: stages.reduce((total, stage) => total + stage.count, 0),
    totalCount: stages.reduce((total, stage) => total + stage.count, 0) + mastered.count,
  };
}

/**
 * Applies a post-review rating.
 *
 *  - `again` → reset to Stage 1, due tomorrow
 *  - `good`  → advance one stage (24h → 1 week → 2 weeks → 1 month → Mastered)
 *  - `easy`  → graduate immediately to Mastered
 */
export function applyReviewRating(problem, rating = REVIEW_RATINGS.GOOD, todayStr = getTodayStr()) {
  const current = getProblemReviewState(problem);
  const reviewCount = current.reviewCount + 1;
  const completedStageMeta =
    current.status === 'mastered' ? null : REVIEW_STAGES[current.reviewStage] || REVIEW_STAGES[0];

  if (rating === REVIEW_RATINGS.AGAIN) {
    const nextReviewDate = addDaysToDateStr(todayStr, REVIEW_STAGES[0].intervalDays);
    return {
      reviewState: 'active',
      mastered: false,
      masteredAt: null,
      reviewStage: 0,
      nextReviewDate,
      reviewCount,
      lastReviewedAt: todayStr,
      reviewDates: [nextReviewDate],
      stageMeta: REVIEW_STAGES[0],
      completedStageMeta,
      rating,
    };
  }

  if (rating === REVIEW_RATINGS.EASY) {
    return {
      reviewState: 'mastered',
      mastered: true,
      masteredAt: todayStr,
      reviewStage: MASTERED_STAGE,
      nextReviewDate: null,
      reviewCount,
      lastReviewedAt: todayStr,
      reviewDates: [],
      stageMeta: null,
      completedStageMeta,
      rating,
    };
  }

  const nextStage = Math.min(MASTERED_STAGE, current.reviewStage + 1);

  if (nextStage >= MASTERED_STAGE) {
    return {
      reviewState: 'mastered',
      mastered: true,
      masteredAt: todayStr,
      reviewStage: MASTERED_STAGE,
      nextReviewDate: null,
      reviewCount,
      lastReviewedAt: todayStr,
      reviewDates: [],
      stageMeta: null,
      completedStageMeta,
      rating,
    };
  }

  const nextReviewDate = addDaysToDateStr(todayStr, REVIEW_STAGES[nextStage].intervalDays);
  return {
    reviewState: 'active',
    mastered: false,
    masteredAt: null,
    reviewStage: nextStage,
    nextReviewDate,
    reviewCount,
    lastReviewedAt: todayStr,
    reviewDates: [nextReviewDate],
    stageMeta: REVIEW_STAGES[nextStage],
    completedStageMeta,
    rating,
  };
}

/**
 * Legacy helper retained for callers that always advanced a stage.
 */
export function advanceProblemRevision(problem) {
  return applyReviewRating(problem, REVIEW_RATINGS.GOOD);
}

export function getRatingOptions(problem) {
  const state = getProblemReviewState(problem);
  if (state.status === 'mastered') return [];
  const goodStage = Math.min(MASTERED_STAGE, state.reviewStage + 1);
  return [
    {
      rating: REVIEW_RATINGS.AGAIN,
      label: 'Again',
      detail: '+1d',
      hint: 'Reset to Stage 1',
    },
    {
      rating: REVIEW_RATINGS.GOOD,
      label: 'Good',
      detail: goodStage >= MASTERED_STAGE ? 'Mastered' : `+${REVIEW_STAGES[goodStage].intervalDays}d`,
      hint: goodStage >= MASTERED_STAGE ? 'Graduate now' : `Advance to Stage ${goodStage + 1}`,
    },
    {
      rating: REVIEW_RATINGS.EASY,
      label: 'Easy / Mastered',
      detail: '',
      hint: 'Skip the remaining stages',
    },
  ];
}

function solvedTimestamp(problem) {
  return Number(problem?.solvedTimestamp) || 0;
}

function solvedDate(problem) {
  return normalizeDateStr(problem?.solvedAt) || '';
}

function isExactTimestamp(problem) {
  return Boolean(problem && !problem.solvedAtEstimated && Number(problem.solvedTimestamp) > 0);
}

/**
 * Strict newest-first. Verified exact solves always rank ahead of estimated
 * historical imports so an unverified backlog row is never labeled "Latest Solve".
 */
function compareNewest(a, b) {
  const exactA = isExactTimestamp(a) ? 1 : 0;
  const exactB = isExactTimestamp(b) ? 1 : 0;
  if (exactB !== exactA) return exactB - exactA;
  const tsDiff = solvedTimestamp(b) - solvedTimestamp(a);
  if (tsDiff) return tsDiff;
  const dateDiff = solvedDate(b).localeCompare(solvedDate(a));
  if (dateDiff) return dateDiff;
  return String(b.id || '').localeCompare(String(a.id || ''));
}

function compareOldest(a, b) {
  const tsDiff = solvedTimestamp(a) - solvedTimestamp(b);
  if (tsDiff) return tsDiff;
  const dateDiff = solvedDate(a).localeCompare(solvedDate(b));
  if (dateDiff) return dateDiff;
  return String(a.id || '').localeCompare(String(b.id || ''));
}

function compareOverdue(a, b) {
  const dateDiff = String(b.state.nextReviewDate || '').localeCompare(String(a.state.nextReviewDate || ''));
  if (dateDiff) return dateDiff;
  return compareNewest(a.problem, b.problem);
}

/**
 * Builds a stable, capped queue for today.
 *
 * Only LeetCode (and other non-Codeforces) problems participate. Codeforces is
 * excluded entirely: it never occupies a review slot, a due count, or the
 * backlog counter, but stays practiceable from every other surface.
 *
 * Priority, strictly in order:
 *   1. Active due reviews (nextReviewAt <= today), most recently due first.
 *   2. Remaining slots: most recently solved problems first (solvedAt desc).
 *   3. Exactly one slot/day from the oldest unscheduled backlog.
 *
 * There is no difficulty tie-breaker, so the queue always follows real solve
 * chronology instead of jumping to arbitrary Medium/Hard rows.
 *
 * Problems reviewed today stay in the queue as completed entries, so finishing
 * a card never silently refills the queue beyond the configured cap.
 */
export function buildReviewQueue(problems = [], options = {}) {
  const todayStr = options.today || getTodayStr();
  const dailyCap = normalizeDailyCap(options.dailyCap);
  const extraPulled = Math.max(0, Math.floor(Number(options.extraPulled) || 0));
  const target = dailyCap + extraPulled;

  const enriched = problems
    .filter(isReviewableProblem)
    .map((problem) => ({
      problem,
      state: getProblemReviewState(problem),
    }));

  const completedToday = enriched
    .filter(({ state }) => state.lastReviewedAt === todayStr)
    .sort((a, b) => compareNewest(a.problem, b.problem))
    .map(({ problem, state }) => ({
      ...problem,
      ...state,
      queueSource: 'completed',
    }));

  const completedIds = new Set(completedToday.map((p) => p.id));
  // Never show a progress fraction below 100% just because the cap was lowered
  // after some problems were already reviewed today.
  const effectiveTarget = Math.max(target, completedToday.length);

  const activeDue = enriched
    .filter(
      ({ problem, state }) =>
        state.status === 'scheduled' && state.isDue && !completedIds.has(problem.id)
    )
    .sort(compareOverdue)
    .map(({ problem, state }) => ({
      ...problem,
      ...state,
      queueSource: 'overdue',
    }));

  // Get scheduled but not due problems (for filling remaining slots)
  const scheduledNotDue = enriched
    .filter(
      ({ problem, state }) =>
        state.status === 'scheduled' && !state.isDue && !completedIds.has(problem.id)
    )
    .sort((a, b) => compareNewest(a.problem, b.problem))
    .map(({ problem, state }) => ({
      ...problem,
      ...state,
      queueSource: 'scheduled',
    }));

  const remainingSlots = Math.max(0, effectiveTarget - completedToday.length);
  const activeTake = activeDue.slice(0, remainingSlots);
  let slotsLeft = remainingSlots - activeTake.length;

  // Fill remaining slots with scheduled but not due problems (newest first)
  const scheduledTake = scheduledNotDue.slice(0, slotsLeft);

  const queue = [
    ...completedToday,
    ...activeTake,
    ...scheduledTake.map((p) => ({ ...p, queueSource: 'scheduled' })),
  ];

  const queueIds = new Set();
  const dedupedQueue = queue.filter((p) => {
    if (!p.id || queueIds.has(p.id)) return false;
    queueIds.add(p.id);
    return true;
  });

  const remainingScheduled = scheduledNotDue.length - scheduledTake.length;
  const totalScheduled = activeDue.length + scheduledNotDue.length;

  return {
    todayStr,
    dailyCap,
    extraPulled,
    target: effectiveTarget,
    queue: dedupedQueue,
    completedToday,
    activeDue,
    scheduledCount: totalScheduled,
    scheduledRemaining: remainingScheduled,
    completedCount: completedToday.length,
    remainingCount: Math.max(0, dedupedQueue.length - completedToday.length),
    activeOverdueCount: activeDue.length,
    hasMoreCandidates: remainingScheduled > 0 || activeDue.length > activeTake.length,
  };
}

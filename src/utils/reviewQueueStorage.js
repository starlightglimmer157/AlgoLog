import { getTodayStr } from './spacedRepetition.js';

const KEY = 'algolog-review-extras-v1';

export function loadReviewExtras(uid) {
  const today = getTodayStr();
  try {
    const raw = localStorage.getItem(`${KEY}:${uid || 'local'}`);
    if (!raw) return { date: today, extraPulled: 0 };
    const parsed = JSON.parse(raw);
    const extraPulled = Math.max(0, Math.floor(Number(parsed?.extraPulled) || 0));
    if (parsed?.date !== today) return { date: today, extraPulled: 0 };
    return { date: today, extraPulled };
  } catch {
    return { date: today, extraPulled: 0 };
  }
}

export function saveReviewExtras(uid, extraPulled) {
  try {
    localStorage.setItem(
      `${KEY}:${uid || 'local'}`,
      JSON.stringify({
        date: getTodayStr(),
        extraPulled: Math.max(0, Math.floor(Number(extraPulled) || 0)),
      })
    );
  } catch {}
}

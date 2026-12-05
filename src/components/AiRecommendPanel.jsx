import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Play, RefreshCw, Sparkles } from 'lucide-react';
import {
  RECOMMENDATION_PLATFORMS,
  getCuratedFallbackRecommendations,
  loadCachedRecommendations,
  recommendationCacheKey,
  recommendProblems,
  saveCachedRecommendations,
} from '../utils/aiRecommend';

/**
 * AI next-step recommendations (Always-Available).
 *
 * Immediately renders cached recommendations or a deterministic curated starter
 * set of unsolved LeetCode & Codeforces problems — never an empty screen or
 * error box. Refreshes silently in the background when no cache exists or when
 * the user's total solved count changes.
 */
export default function AiRecommendPanel({
  problems = [],
  uid = null,
  topic = null,
  count = 3,
  cacheScope = 'next',
  cfRating = 0,
  heading,
  subhead,
}) {
  const [platform, setPlatform] = useState('All');

  const curatedFallback = useMemo(
    () =>
      getCuratedFallbackRecommendations({
        problems,
        platform,
        topic,
        count,
        cfRating,
      }),
    [problems, platform, topic, count, cfRating]
  );

  const [data, setData] = useState(() => curatedFallback);
  const [refreshing, setRefreshing] = useState(false);

  const problemsRef = useRef(problems);
  problemsRef.current = problems;
  const fallbackRef = useRef(curatedFallback);
  fallbackRef.current = curatedFallback;
  const requestRef = useRef(0);

  const cacheKey = recommendationCacheKey({ scope: cacheScope, topic, platform });
  const solvedCount = problems.length;

  // Keep immediate curated list in sync when switching platform/topic before async cache resolves
  useEffect(() => {
    setData((prev) => {
      if (prev?.source === 'ai' && prev?.platform === platform && prev?.topic === (topic || null)) {
        return prev;
      }
      return fallbackRef.current;
    });
  }, [platform, topic]);

  const run = useCallback(
    async (key, { force = false } = {}) => {
      const requestId = ++requestRef.current;

      if (!force) {
        const cached = await loadCachedRecommendations(uid, key);
        if (requestId !== requestRef.current) return;
        if (cached?.recommendations?.length) {
          setData(cached);
          // Only silently refresh if user's total solved count changed since this cache was built
          if (cached.solvedCount === problemsRef.current.length) {
            setRefreshing(false);
            return;
          }
        } else {
          setData(fallbackRef.current);
        }
      }

      if (!problemsRef.current.length && !force) {
        setRefreshing(false);
        return;
      }

      setRefreshing(true);
      try {
        const next = await recommendProblems({
          problems: problemsRef.current,
          platform,
          topic,
          count,
          cfRating,
        });
        if (requestId !== requestRef.current) return;
        if (next?.recommendations?.length) {
          setData(next);
          await saveCachedRecommendations(uid, key, next);
        }
      } catch {
        // Silent failover: keep showing curated starter set or cached recommendations
      } finally {
        if (requestId === requestRef.current) {
          setRefreshing(false);
        }
      }
    },
    [uid, platform, topic, count, cfRating]
  );

  useEffect(() => {
    run(cacheKey);
  }, [cacheKey, solvedCount, run]);

  const recommendations = data?.recommendations?.length
    ? data.recommendations
    : curatedFallback.recommendations;

  return (
    <section className="panel ai-panel">
      <div className="panel-heading">
        <div>
          <h2 className="ai-panel-title">
            <Sparkles size={14} strokeWidth={1.6} /> {heading || 'Recommended Next'}
          </h2>
          <p>{subhead || 'Curated & AI picks tailored to your solved log'}</p>
        </div>
        <div className="ai-panel-actions">
          <div className="platform-toggle" role="group" aria-label="Recommendation platform">
            {RECOMMENDATION_PLATFORMS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={platform === option}
                className={platform === option ? 'active' : ''}
                onClick={() => setPlatform(option)}
              >
                {option}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="filter-btn"
            title="Refresh recommendations"
            onClick={() => run(cacheKey, { force: true })}
            disabled={refreshing}
          >
            {refreshing ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} strokeWidth={1.5} />}
          </button>
        </div>
      </div>

      <div className={`rec-list${topic ? ' rec-list-grid' : ''}`}>
        {recommendations.map((rec) => (
          <article className="rec-card" key={`${rec.platform}-${rec.title}`}>
            <div className="rec-card-head">
              <span className={`platform-mini ${rec.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                {rec.platform === 'LeetCode' ? 'L' : 'C'}
              </span>
              <b>{rec.title}</b>
              {rec.step && <i className="rec-step">{rec.step}</i>}
            </div>
            <div className="rec-meta">
              <span>{rec.platform}</span>
              {rec.difficulty && <span>{rec.difficulty}</span>}
              <span className="rec-category">{rec.primaryCategory}</span>
              {rec.subPattern && <span>{rec.subPattern}</span>}
              {rec.problemId && <span className="rec-id">{rec.problemId}</span>}
            </div>
            {rec.reason && <p className="rec-reason">{rec.reason}</p>}
            <div className="rec-actions">
              {rec.url ? (
                <a className="primary-btn compact-btn" href={rec.url} target="_blank" rel="noreferrer">
                  <Play size={12} strokeWidth={1.6} /> Practice
                </a>
              ) : (
                <span className="rec-nolink">No direct link</span>
              )}
            </div>
          </article>
        ))}
      </div>

      <div className="ai-panel-foot">
        <span>
          {data?.source === 'curated'
            ? refreshing
              ? 'Curated starter set · personalizing in background…'
              : 'Curated starter set'
            : `Updated ${new Date(data.generatedAt).toLocaleString()}`}
        </span>
        <span>Solved problems excluded</span>
      </div>
    </section>
  );
}

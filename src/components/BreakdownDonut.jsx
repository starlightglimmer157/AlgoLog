import React, { useMemo, useState } from 'react';
import {
  computeCodeforcesBreakdownSlices,
  computeLeetCodeDifficultyBreakdown,
  computePlatformBreakdown,
} from '../utils/analytics';

const RADIUS = 44;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function BreakdownDonut({ problems = [] }) {
  const [mode, setMode] = useState('leetcode'); // 'leetcode' | 'codeforces' | 'platform'
  const [hoveredKey, setHoveredKey] = useState(null);

  const data = useMemo(() => {
    if (mode === 'codeforces') return computeCodeforcesBreakdownSlices(problems);
    if (mode === 'platform') return computePlatformBreakdown(problems);
    return computeLeetCodeDifficultyBreakdown(problems);
  }, [mode, problems]);

  const { total, slices } = data;
  const activeSlice = slices.find((s) => s.key === hoveredKey) || null;

  // Build SVG arc segments cleanly without rounding drift
  let accumulated = 0;
  const segments = slices
    .filter((s) => s.count > 0 && total > 0)
    .map((s) => {
      const fraction = s.count / total;
      const arcLength = fraction * CIRCUMFERENCE;
      const offset = -accumulated * CIRCUMFERENCE;
      accumulated += fraction;
      return {
        ...s,
        arcLength,
        offset,
      };
    });

  return (
    <div className="donut-widget">
      <div className="donut-mode-switch" role="tablist" aria-label="Breakdown mode">
        <button
          role="tab"
          aria-selected={mode === 'leetcode'}
          className={mode === 'leetcode' ? 'active' : ''}
          onClick={() => {
            setMode('leetcode');
            setHoveredKey(null);
          }}
        >
          LeetCode
        </button>
        <button
          role="tab"
          aria-selected={mode === 'codeforces'}
          className={mode === 'codeforces' ? 'active' : ''}
          onClick={() => {
            setMode('codeforces');
            setHoveredKey(null);
          }}
        >
          Codeforces
        </button>
        <button
          role="tab"
          aria-selected={mode === 'platform'}
          className={mode === 'platform' ? 'active' : ''}
          onClick={() => {
            setMode('platform');
            setHoveredKey(null);
          }}
        >
          Platform
        </button>
      </div>

      <div className="difficulty-content">
        <div className="svg-donut-wrap">
          <svg viewBox="0 0 116 116" className="svg-donut" role="img" aria-label={`Solved breakdown (${total} total)`}>
            <circle
              cx="58"
              cy="58"
              r={RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="12"
            />
            {segments.map((seg) => {
              const isActive = hoveredKey === seg.key;
              const isDimmed = hoveredKey !== null && !isActive;
              return (
                <circle
                  key={seg.key}
                  cx="58"
                  cy="58"
                  r={RADIUS}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isActive ? 14 : 12}
                  strokeDasharray={`${seg.arcLength} ${CIRCUMFERENCE}`}
                  strokeDashoffset={seg.offset}
                  transform="rotate(-90 58 58)"
                  style={{
                    opacity: isDimmed ? 0.35 : 1,
                    transition: 'opacity 160ms ease, stroke-width 160ms ease',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                />
              );
            })}
          </svg>
          <div className="donut-center">
            <strong>{activeSlice ? activeSlice.count : total}</strong>
            <small>{activeSlice ? activeSlice.label : mode === 'platform' ? 'total' : mode}</small>
          </div>
          {activeSlice && (
            <div className="chart-tooltip">
              <span className="ct-dot" style={{ background: activeSlice.color }} />
              <b>{activeSlice.label}</b>
              <span>
                {activeSlice.count} ({activeSlice.pct}%)
              </span>
            </div>
          )}
        </div>

        <div className="difficulty-legend">
          {slices.length === 0 ? (
            <div className="muted-copy" style={{ fontSize: 12 }}>
              No solved problems logged yet.
            </div>
          ) : (
            slices.map((s) => (
              <div
                key={s.key}
                className={`diff-line ${hoveredKey === s.key ? 'active' : ''}`}
                onMouseEnter={() => setHoveredKey(s.key)}
                onMouseLeave={() => setHoveredKey(null)}
              >
                <i style={{ background: s.color }} />
                <span title={s.sublabel}>{s.label}</span>
                <b>{s.count}</b>
                <small>{total ? Math.round((s.count / total) * 100) : 0}%</small>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

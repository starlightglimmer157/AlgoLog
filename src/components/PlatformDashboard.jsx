import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Flame,
  Pencil,
  Play,
  RefreshCw,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import PatternLibrary from './PatternLibrary';
import {
  compareProblemsChronological,
  computeCodeforcesTierBreakdown,
  deduplicateProblems,
  evaluateMilestone,
  formatSolvedAtDisplay,
  getSafeProblemUrl,
  normalizeDifficultyBucket,
} from '../utils/analytics';

const PAGE_SIZE = 50;

export default function PlatformDashboard({
  platform,
  problems,
  handle,
  cfProfile = null,
  cfContests = [],
  syncing,
  onSync,
  onOpenNotes,
  onOpenPractice,
  milestone = null,
  onOpenMilestone,
  streak = 0,
  uid = null,
}) {
  const [subTab, setSubTab] = useState('topics'); // 'topics' | 'chronological' | 'contests'
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSubTab('topics');
    setSortAsc(false);
    setPage(1);
  }, [platform]);

  useEffect(() => {
    setPage(1);
  }, [sortAsc]);

  const platProblems = useMemo(() => {
    const filtered = problems.filter((p) => p.platform === platform);
    return deduplicateProblems(filtered).sort((a, b) => compareProblemsChronological(a, b, sortAsc));
  }, [problems, platform, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(platProblems.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const pageRows = platProblems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const milestoneProgress = useMemo(
    () =>
      evaluateMilestone(milestone, {
        solved: platProblems.length,
        cfRating: cfProfile?.rating || 0,
        streak,
      }),
    [milestone, platProblems.length, cfProfile?.rating, streak]
  );

  const breakdown = useMemo(() => {
    if (platform === 'Codeforces') {
      return computeCodeforcesTierBreakdown(platProblems);
    }
    const buckets = { Easy: 0, Medium: 0, Hard: 0 };
    let unrated = 0;
    platProblems.forEach((p) => {
      const b = normalizeDifficultyBucket(p.difficulty);
      if (buckets[b] !== undefined) buckets[b]++;
      else unrated++;
    });
    if (unrated > 0) buckets.Unrated = unrated;
    return buckets;
  }, [platProblems, platform]);

  const totalAttempts = platProblems.reduce((sum, p) => sum + Math.max(1, Number(p.attempts) || 1), 0);
  const isCodeforces = platform === 'Codeforces';

  return (
    <div className="platform-dashboard">
      <div className="page-title-row">
        <div>
          <div className="eyebrow">
            PLATFORM WORKSPACE · {handle ? `@${handle}` : 'LOCAL LOG'}
            {isCodeforces && cfProfile?.rating ? ` · ${cfProfile.rating} (${cfProfile.rank})` : ''}
          </div>
          <h1>{platform} Dashboard</h1>
          <p className="subhead">
            {isCodeforces
              ? 'Every unique accepted problem across contests, gyms, and problemsets—deduplicated exactly like your Codeforces profile.'
              : `Chronological solve history, difficulty distribution, and topic blocks for ${platform}.`}
          </p>
          {isCodeforces && cfProfile?.handle && (
            <p className="subhead" style={{ fontSize: 11.5, marginTop: 4 }}>
              Profile @{cfProfile.handle} · <b>{platProblems.length}</b> unique accepted problem
              {platProblems.length === 1 ? '' : 's'}
            </p>
          )}
        </div>
        {(platform === 'LeetCode' || platform === 'Codeforces') && (
          <button className="primary-btn" onClick={() => onSync(platform, { forceRefresh: true })} disabled={syncing === platform}>
            <RefreshCw size={15} strokeWidth={1.6} className={syncing === platform ? 'spin' : ''} />
            {syncing === platform ? `Syncing ${platform}…` : `Sync ${platform}`}
          </button>
        )}
      </div>

      {/* Platform Summary Cards */}
      <div className="stats-grid">
        <div className="stat-card tone-green">
          <div className="stat-icon green">
            <CheckCircle2 size={17} strokeWidth={1.6} />
          </div>
          <div className="stat-label">{platform} Solved</div>
          <div className="stat-value">{platProblems.length}</div>
          <div className="stat-foot">verified accepted problems</div>
        </div>

        <div className="stat-card tone-gold">
          <div className="stat-icon gold">
            <TrendingUp size={17} strokeWidth={1.6} />
          </div>
          <div className="stat-label">Submissions / Attempts</div>
          <div className="stat-value">{totalAttempts}</div>
          <div className="stat-foot">across {platProblems.length} problems</div>
        </div>

        <div className="stat-card tone-purple" style={{ gridColumn: 'span 2' }}>
          <div className="stat-icon purple">
            <Flame size={17} strokeWidth={1.6} />
          </div>
          <div className="stat-label">
            {isCodeforces ? 'Rating Tier Breakdown' : 'Difficulty Breakdown'}
          </div>
          <div className="plat-breakdown-pills">
            {Object.entries(breakdown).map(([label, count]) => (
              <div key={label} className="bd-pill">
                <span>{label}</span>
                <b>{count}</b>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Per-platform milestone */}
      <section className="panel platform-milestone-panel">
        <div className="platform-milestone-head">
          <span className="milestone-badge">
            <Target size={13} strokeWidth={1.5} /> {platform} milestone
          </span>
          {milestoneProgress && (
            <button
              type="button"
              className="icon-btn"
              style={{ padding: 3 }}
              title={`Edit ${platform} milestone`}
              onClick={() => onOpenMilestone?.()}
            >
              <Pencil size={12} strokeWidth={1.5} />
            </button>
          )}
        </div>

        {milestoneProgress ? (
          <>
            <strong className="milestone-title">{milestoneProgress.title}</strong>
            <div className="milestone-metrics">
              <span className="mono-num">
                <b>{milestoneProgress.current}</b> / {milestoneProgress.target} {milestoneProgress.unit}
              </span>
              <span className="mono-num milestone-pct">{milestoneProgress.pct}%</span>
            </div>
            <div className="progress-track">
              <i
                style={{ width: `${milestoneProgress.pct}%` }}
                className={milestoneProgress.completed ? 'complete' : ''}
              />
            </div>
            <p className="milestone-foot">
              {milestoneProgress.completed
                ? 'Milestone achieved — set the next one.'
                : `${milestoneProgress.remaining} ${milestoneProgress.unit === 'rating' ? 'pts' : milestoneProgress.unit} remaining`}
            </p>
          </>
        ) : (
          <>
            <p className="milestone-empty-copy">
              {isCodeforces
                ? 'Set a Codeforces target rating or target problems solved.'
                : 'Set a LeetCode target problems solved.'}
            </p>
            <button type="button" className="secondary-btn compact-btn milestone-cta-btn" onClick={() => onOpenMilestone?.()}>
              <Target size={12} strokeWidth={1.5} /> Set milestone
            </button>
          </>
        )}
      </section>

      {/* Sub-navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div className="plat-subnav" role="tablist" style={{ marginBottom: 0 }}>
          <button
            role="tab"
            aria-selected={subTab === 'topics'}
            className={subTab === 'topics' ? 'active' : ''}
            onClick={() => setSubTab('topics')}
          >
            Topic Blocks
          </button>
          <button
            role="tab"
            aria-selected={subTab === 'chronological'}
            className={subTab === 'chronological' ? 'active' : ''}
            onClick={() => setSubTab('chronological')}
          >
            Chronological List ({platProblems.length})
          </button>
          {isCodeforces && (
            <button
              role="tab"
              aria-selected={subTab === 'contests'}
              className={subTab === 'contests' ? 'active' : ''}
              onClick={() => setSubTab('contests')}
            >
              <Trophy size={13} strokeWidth={1.6} /> Contest History ({cfContests.length})
            </button>
          )}
        </div>

        {subTab === 'chronological' && (
          <button
            className="secondary-btn compact-btn"
            onClick={() => setSortAsc((v) => !v)}
            title="Toggle chronological order"
          >
            <ArrowDownUp size={13} strokeWidth={1.6} />
            {sortAsc ? 'Oldest first' : 'Newest first'}
          </button>
        )}
      </div>

      {subTab === 'chronological' ? (
        <div className="panel problems-panel">
          <div className="problem-table">
            <div className="table-head">
              <span># / PROBLEM</span>
              <span>DIFFICULTY</span>
              <span>TOPICS</span>
              <span>SOLVED DATE</span>
              <span>ACTIONS</span>
            </div>
            {platProblems.length ? (
              pageRows.map((p, index) => {
                const globalIndex = (safePage - 1) * PAGE_SIZE + index;
                const safeUrl = getSafeProblemUrl(p);
                const chronoNum = sortAsc ? globalIndex + 1 : platProblems.length - globalIndex;
                const solvedDate = formatSolvedAtDisplay(p, platform === 'LeetCode');
                return (
                  <div className="problem-row static-row" key={p.id}>
                    <span className="problem-name">
                      <span className="chrono-index">{chronoNum}</span>
                      <span>
                        <b>
                          {safeUrl ? (
                            <a href={safeUrl} target="_blank" rel="noreferrer" className="problem-ext-link">
                              {p.title}
                              <ArrowUpRight size={12} strokeWidth={1.6} />
                            </a>
                          ) : (
                            p.title
                          )}
                        </b>
                        <small>
                          #{p.number || '—'} · {Math.max(1, Number(p.attempts) || 1)} attempt
                          {Math.max(1, Number(p.attempts) || 1) === 1 ? '' : 's'}
                        </small>
                      </span>
                    </span>
                    <span>
                      <i
                        className={`difficulty-badge ${
                          p.difficulty === 'Easy'
                            ? 'easy-badge'
                            : p.difficulty === 'Hard'
                            ? 'hard-badge'
                            : /^\d/.test(String(p.difficulty || ''))
                            ? 'rating-badge'
                            : p.difficulty === 'Unrated'
                            ? 'unrated-badge'
                            : 'medium-badge'
                        }`}
                      >
                        {p.difficulty || 'Unrated'}
                      </i>
                    </span>
                    <span className="topic-cell">
                      {(p.topics || []).slice(0, 2).map((t) => (
                        <i key={t}>{t}</i>
                      ))}
                    </span>
                    <span className="date-cell" title={p.solvedTimestamp ? `Exact submission timestamp: ${p.solvedTimestamp}` : undefined}>
                      <Calendar size={12} strokeWidth={1.6} style={{ marginRight: 5 }} />
                      {solvedDate || '—'}
                    </span>
                    <span className="row-action-btns">
                      <button className="secondary-btn compact-btn" onClick={() => onOpenNotes(p)}>
                        <FileText size={12} strokeWidth={1.6} /> Notes
                        {(String(p.notes || '').trim() || p.aiInsight?.coreTrick) && (
                          <i className="notes-dot" title="Saved notes or AI insight" />
                        )}
                      </button>
                      <button className="primary-btn compact-btn" onClick={() => onOpenPractice(p)}>
                        <Play size={12} strokeWidth={1.6} /> Practice
                      </button>
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="empty-state">
                <b>No {platform} problems logged yet</b>
                <span>
                  {isCodeforces
                    ? 'Enter your single Codeforces handle in Settings and click Save & Sync.'
                    : `Click Sync ${platform} above or log a problem manually.`}
                </span>
              </div>
            )}
          </div>

          {platProblems.length > PAGE_SIZE && (
            <div className="pagination-bar">
              <span className="pagination-summary">
                Page {safePage} of {pageCount} · {platProblems.length} problems
              </span>
              <div className="pagination-actions">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={safePage <= 1}
                >
                  <ChevronLeft size={13} strokeWidth={1.6} /> Previous
                </button>
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
                  disabled={safePage >= pageCount}
                >
                  Next <ChevronRight size={13} strokeWidth={1.6} />
                </button>
              </div>
            </div>
          )}
        </div>
      ) : subTab === 'contests' && isCodeforces ? (
        <div className="panel problems-panel">
          <div className="table-toolbar">
            <div className="table-count">
              <b>{cfContests.length}</b> rated contest{cfContests.length === 1 ? '' : 's'}
              {cfProfile?.maxRating ? (
                <span className="contest-meta-pill">
                  Peak rating <b>{cfProfile.maxRating}</b> ({cfProfile.maxRank})
                </span>
              ) : null}
            </div>
          </div>
          <div className="problem-table contest-table">
            <div className="table-head contest-head">
              <span>CONTEST</span>
              <span>DATE</span>
              <span>RANK</span>
              <span>RATING</span>
              <span>DELTA</span>
            </div>
            {cfContests.length ? (
              cfContests.map((c) => {
                const delta = Number(c.ratingDelta) || 0;
                const deltaStr = delta > 0 ? `+${delta}` : String(delta);
                return (
                  <div className="problem-row contest-row" key={c.id}>
                    <span className="problem-name">
                      <span>
                        <b>
                          <a href={c.url} target="_blank" rel="noreferrer" className="problem-ext-link">
                            {c.contestName}
                            <ArrowUpRight size={12} strokeWidth={1.6} />
                          </a>
                        </b>
                        <small>Contest #{c.contestId}</small>
                      </span>
                    </span>
                    <span className="date-cell">{c.date || '—'}</span>
                    <span className="mono-cell">#{c.rank || '—'}</span>
                    <span className="mono-cell">
                      <span className="muted-num">{c.oldRating}</span> → <b>{c.newRating}</b>
                    </span>
                    <span>
                      <span className={`delta-badge ${delta > 0 ? 'pos' : delta < 0 ? 'neg' : 'flat'}`}>
                        {deltaStr}
                      </span>
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="empty-state">
                <Trophy size={24} strokeWidth={1.6} />
                <b>No contest rating history found</b>
                <span>
                  {handle
                    ? `Sync @${handle} to load rated contest participation.`
                    : 'Connect your Codeforces handle in Settings to view contest history.'}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <PatternLibrary
          problems={problems}
          platformFilter={platform}
          showHeader={false}
          showPlatformTabs={false}
          openNotes={onOpenNotes}
          openPractice={onOpenPractice}
          uid={uid}
          cfRating={cfProfile?.rating || 0}
        />
      )}
    </div>
  );
}

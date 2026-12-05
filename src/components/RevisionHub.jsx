import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  GraduationCap,
  History,
  Layers,
  Play,
  Plus,
  Trophy,
  X,
} from 'lucide-react';
import {
  REVIEW_STAGES,
  buildReviewQueue,
  getProblemRevisionState,
  getRatingOptions,
  getReviewStageBuckets,
  getTodayStr,
} from '../utils/spacedRepetition';
import { deduplicateProblems, formatLocalDate, formatSolvedAtDisplay } from '../utils/analytics';

function hasProblemNotes(problem) {
  return Boolean(String(problem?.notes || '').trim()) || Boolean(problem?.aiInsight?.coreTrick);
}

function difficultyBadgeClass(difficulty) {
  if (difficulty === 'Easy') return 'easy-badge';
  if (difficulty === 'Hard') return 'hard-badge';
  if (/^\d/.test(String(difficulty || ''))) return 'rating-badge';
  if (difficulty === 'Unrated') return 'unrated-badge';
  return 'medium-badge';
}

export function RevisionQueueView({
  problems,
  dailyCap = 5,
  extraPulled = 0,
  onPullMore,
  onRateRevision,
  onStartRevisionPractice,
  onOpenNotes,
  onAddProblem,
}) {
  const uniqueProblems = useMemo(() => deduplicateProblems(problems), [problems]);
  const queueData = useMemo(
    () => buildReviewQueue(uniqueProblems, { dailyCap, extraPulled }),
    [uniqueProblems, dailyCap, extraPulled]
  );

  const {
    queue,
    target,
    completedCount,
    remainingCount,
    scheduledRemaining,
    activeOverdueCount,
    hasMoreCandidates,
    dailyCap: activeCap,
  } = queueData;

  const [activeBucket, setActiveBucket] = useState('queue');

  // Live stage visibility: the cap still owns the daily queue, but every stage
  // bucket (and the backlog / mastered pool) stays inspectable with real counts.
  const buckets = useMemo(() => getReviewStageBuckets(uniqueProblems), [uniqueProblems]);

  const bucketTabs = useMemo(
    () => [
      {
        id: 'queue',
        label: "Today's Queue",
        count: queue.length,
        title: "Today's queue",
        subtitle: `Capped at ${activeCap} problem${activeCap === 1 ? '' : 's'} per day.`,
      },
      ...buckets.stages.map((stage, index) => ({
        id: `stage-${index}`,
        label: `${stage.tabLabel} · Stage ${index + 1}`,
        count: stage.count,
        title: stage.title,
        subtitle: stage.subtitle,
      })),
      {
        id: 'mastered',
        label: 'Mastered',
        count: buckets.mastered.count,
        title: 'Mastered',
        subtitle: 'Graduated after the 1-month checkpoint.',
      },
    ],
    [buckets, queue.length, activeCap]
  );

  const activeTab = bucketTabs.find((tab) => tab.id === activeBucket) || bucketTabs[0];
  const activeBucketRows =
    activeBucket === 'mastered'
      ? buckets.mastered.problems
      : activeBucket.startsWith('stage-')
      ? buckets.stages[Number(activeBucket.split('-')[1])]?.problems || []
      : [];

  const progressPct = target > 0 ? Math.min(100, Math.round((completedCount / target) * 100)) : 0;
  const targetComplete = completedCount > 0 && remainingCount === 0;
  const canPullMore = targetComplete && hasMoreCandidates && typeof onPullMore === 'function';

  return (
    <div className="revision-hub-wrap">
      <div className="page-title-row">
        <div>
          <div className="eyebrow">DAILY SPACED REPETITION</div>
          <h1>Today's review queue</h1>
          <p className="subhead">
            {activeCap} LeetCode problems per day, filled in strict solve order: due reviews first, then your most
            recent solves. Cadence runs 24 hours → 1 week → 2 weeks → 1 month → Mastered.
            Codeforces problems never enter this queue.
          </p>
        </div>
        <div className="review-count">
          <Flame size={15} strokeWidth={1.5} color="#D29922" />
          <span>{remainingCount} due today</span>
        </div>
      </div>

      <section className="panel review-progress-panel">
        <div className="review-progress-head">
          <div className="review-progress-main">
            <span className="review-progress-label">Today's progress</span>
            <b>
              {completedCount} / {target} completed today
            </b>
          </div>
          <div className="review-progress-stats">
            <span>
              <Layers size={12} strokeWidth={1.5} /> {scheduledRemaining} scheduled
            </span>
            <span>
              <Clock size={12} strokeWidth={1.5} /> {activeOverdueCount} overdue
            </span>
            <span>Cap {activeCap}/day</span>
          </div>
        </div>
        <div className="review-progress-track">
          <i style={{ width: `${progressPct}%` }} />
        </div>
      </section>

      <div className="stage-tabs" role="tablist" aria-label="Review stage breakdown">
        {bucketTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeBucket === tab.id}
            className={`stage-tab${activeBucket === tab.id ? ' active' : ''}${tab.id === 'queue' ? ' stage-tab-queue' : ''}`}
            onClick={() => setActiveBucket(tab.id)}
          >
            <span>{tab.label}</span>
            <b>{tab.count}</b>
          </button>
        ))}
      </div>

      {targetComplete && (
        <div className="review-complete-banner">
          <CheckCircle2 size={15} strokeWidth={1.5} />
          <span>
            Today's {target}-problem queue is complete. {scheduledRemaining} scheduled problems remain.
          </span>
        </div>
      )}

      {activeBucket !== 'queue' ? (
        <div className="panel stage-bucket-panel">
          <div className="stage-bucket-head">
            <div>
              <h2>{activeTab.title}</h2>
              <p>{activeTab.subtitle}</p>
            </div>
            <span className="stage-bucket-count">
              {activeBucketRows.length} problem{activeBucketRows.length === 1 ? '' : 's'}
            </span>
          </div>

          {activeBucketRows.length === 0 ? (
            <div className="muted-copy stage-bucket-empty">Nothing sits in this bucket right now.</div>
          ) : (
            <div className="stage-bucket-list">
              {activeBucketRows.map((p) => (
                <div className="stage-bucket-row" key={p.id}>
                  <span className={`platform-mini ${p.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                    {p.platform === 'LeetCode' ? 'L' : p.platform === 'Codeforces' ? 'C' : p.platform?.[0]}
                  </span>
                  <div className="stage-bucket-meta">
                    <b>
                      {p.number ? `${p.number}. ` : ''}
                      {p.title}
                    </b>
                    <small>
                      Solved {formatSolvedAtDisplay(p) || '—'}
                      {p.nextReviewDate ? ` · Due ${p.nextReviewDate}` : ''}
                      {p.reviewCount
                        ? ` · ${p.reviewCount} review${p.reviewCount === 1 ? '' : 's'}`
                        : ''}
                    </small>
                  </div>
                  <i className={`difficulty-badge ${difficultyBadgeClass(p.difficulty)}`}>
                    {p.difficulty || 'Unrated'}
                  </i>
                  <div className="stage-bucket-actions">
                    <button className="secondary-btn compact-btn" onClick={() => onOpenNotes(p)}>
                      Notes
                      {hasProblemNotes(p) && <i className="notes-dot" title="Saved notes or AI insight" />}
                    </button>
                    <button className="secondary-btn compact-btn" onClick={() => onStartRevisionPractice(p)}>
                      <Play size={12} strokeWidth={1.5} /> Revise
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : queue.length === 0 ? (
        <div className="panel review-empty-hero">
          <div className="celebration-flame-badge small">
            <Flame size={22} strokeWidth={1.5} />
          </div>
          <h2>All caught up for today</h2>
          <p>
            Nothing is scheduled right now. New solves enter Stage 1 automatically.
          </p>
          <button className="primary-btn" onClick={onAddProblem}>
            Log a new problem <ArrowUpRight size={14} strokeWidth={1.5} />
          </button>
        </div>
      ) : (
        <div className="review-queue-list">
          {queue.map((p) => {
            const completed = p.queueSource === 'completed';
            const mastered = p.status === 'mastered';
            const options = getRatingOptions(p);
            const stageIndex = Math.min(
              REVIEW_STAGES.length - 1,
              Math.max(0, Number(p.reviewStage) || 0)
            );
            const stageMeta = REVIEW_STAGES[stageIndex];
            const reason =
              p.queueSource === 'overdue'
                ? { label: `Stage ${stageIndex + 1} · ${stageMeta.tabLabel}`, cls: 'overdue' }
                : p.queueSource === 'scheduled'
                ? { label: 'Scheduled', cls: 'scheduled' }
                : p.queueSource === 'completed'
                ? { label: 'Reviewed Today', cls: 'completed' }
                : null;

            return (
              <article key={p.id} className={`review-card ${completed ? 'is-completed' : ''}`}>
                <div className="review-card-top">
                  <div className="review-card-main">
                    <span className={`platform-mini ${p.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                      {p.platform === 'LeetCode' ? 'L' : p.platform === 'Codeforces' ? 'C' : p.platform[0]}
                    </span>
                    <div className="review-card-meta">
                      <div className="review-card-title">
                        <b>
                          {p.number ? `${p.number}. ` : ''}
                          {p.title}
                        </b>
                        {completed && (
                          <span className="review-done-chip">
                            <Check size={11} strokeWidth={2} /> Done
                          </span>
                        )}
                        {mastered && (
                          <span className="review-mastered-chip">
                            <GraduationCap size={11} strokeWidth={1.5} /> Mastered
                          </span>
                        )}
                        {!completed && reason && (
                          <span className={`review-source-chip ${reason.cls}`}>
                            {reason.label}
                          </span>
                        )}
                      </div>
                      <small>
                        Solved {formatSolvedAtDisplay(p) || '—'}
                        {p.nextReviewDate ? ` · Due ${p.nextReviewDate}` : ''}
                        {p.topics?.length ? ` · ${p.topics.slice(0, 3).join(', ')}` : ''}
                      </small>
                    </div>
                  </div>

                  <div className="review-card-side">
                    <i className={`difficulty-badge ${difficultyBadgeClass(p.difficulty)}`}>
                      {p.difficulty || 'Unrated'}
                    </i>
                    <div className="review-card-actions">
                      <button className="secondary-btn compact-btn" onClick={() => onOpenNotes(p)}>
                        Notes
                        {hasProblemNotes(p) && <i className="notes-dot" title="Saved notes or AI insight" />}
                      </button>
                      {!completed && (
                        <button className="secondary-btn compact-btn" onClick={() => onStartRevisionPractice(p)}>
                          <Play size={12} strokeWidth={1.5} /> Revise
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {!completed && options.length > 0 && (
                  <div className="review-rating-row">
                    <span className="rating-prompt">Rate recall</span>
                    <div className="rating-actions">
                      {options.map((option) => (
                        <button
                          key={option.rating}
                          className={`rating-btn rating-${option.rating}`}
                          title={option.hint}
                          onClick={() => onRateRevision(p, option.rating)}
                        >
                          <b>{option.label}</b>
                          {option.detail && <small>{option.detail}</small>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {completed && (
                  <div className="review-completed-note">
                    {mastered
                      ? 'Graduated to Mastered — no further reviews unless you reset it.'
                      : p.nextReviewDate
                      ? `Next review scheduled for ${p.nextReviewDate}.`
                      : 'Completed for today.'}
                  </div>
                )}
              </article>
            );
          })}

          {canPullMore && (
            <div className="review-pull-row">
              <button className="secondary-btn" onClick={onPullMore}>
                <Plus size={13} strokeWidth={1.5} /> Pull 3 more from scheduled
              </button>
              <span>{scheduledRemaining} scheduled problems still waiting</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ActivityAndRevisionCalendar({
  problems,
  month,
  setMonth,
  onOpenNotes,
  onPractice,
  onStartRevisionPractice,
}) {
  const [calendarMode, setCalendarMode] = useState('both'); // 'both' | 'solved' | 'revisions'
  const [selectedDay, setSelectedDay] = useState(getTodayStr());

  const uniqueProblems = useMemo(() => deduplicateProblems(problems), [problems]);

  const year = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(year, m, 1);
  const start = (first.getDay() + 6) % 7;
  const days = new Date(year, m + 1, 0).getDate();
  const monthPrefix = `${year}-${String(m + 1).padStart(2, '0')}`;

  const { solvedByDate, revisionsByDate } = useMemo(() => {
    const sMap = {};
    const rMap = {};
    const todayStr = getTodayStr();
    
    uniqueProblems.forEach((p) => {
      if (p.solvedAt) {
        (sMap[p.solvedAt] ??= []).push(p);
      }
      const state = getProblemRevisionState(p);
      if (state.nextReviewDate) {
        // Project overdue reviews onto today's date
        const displayDate = state.nextReviewDate < todayStr ? todayStr : state.nextReviewDate;
        (rMap[displayDate] ??= []).push({
          ...p,
          ...state,
          stageMeta: REVIEW_STAGES[state.reviewStage],
          isProjected: state.nextReviewDate < todayStr, // Flag for visual distinction
        });
      }
    });
    return { solvedByDate: sMap, revisionsByDate: rMap };
  }, [uniqueProblems]);

  const monthSolvedCount = Object.entries(solvedByDate)
    .filter(([d]) => d.startsWith(monthPrefix))
    .reduce((n, [, list]) => n + list.length, 0);

  const monthRevisionCount = Object.entries(revisionsByDate)
    .filter(([d]) => d.startsWith(monthPrefix))
    .reduce((n, [, list]) => n + list.length, 0);

  const selectedSolved = solvedByDate[selectedDay] || [];
  const selectedRevisions = revisionsByDate[selectedDay] || [];

  return (
    <>
      <div className="page-title-row">
        <div>
          <div className="eyebrow">SOLVE HISTORY & REVISION SCHEDULE</div>
          <h1>Activity calendar</h1>
          <p className="subhead">
            See every problem you solved by date alongside your upcoming 24-hour, 1-week, 2-week, and 1-month
            revision checkpoints.
          </p>
        </div>

        <div className="calendar-mode-toggle panel">
          <button className={calendarMode === 'both' ? 'active' : ''} onClick={() => setCalendarMode('both')}>
            All Activity
          </button>
          <button className={calendarMode === 'solved' ? 'active' : ''} onClick={() => setCalendarMode('solved')}>
            Solved ({monthSolvedCount})
          </button>
          <button className={calendarMode === 'revisions' ? 'active' : ''} onClick={() => setCalendarMode('revisions')}>
            Revisions ({monthRevisionCount})
          </button>
        </div>
      </div>

      <div className="calendar-layout">
        <section className="panel calendar-panel">
          <div className="calendar-head">
            <div>
              <h2>{month.toLocaleDateString('en', { month: 'long', year: 'numeric' })}</h2>
              <span>
                {monthSolvedCount} solved · {monthRevisionCount} revisions scheduled
              </span>
            </div>
            <div className="month-nav">
              <button onClick={() => setMonth(new Date(year, m - 1, 1))} aria-label="Previous month">
                <ChevronLeft size={16} strokeWidth={1.5} />
              </button>
              <button
                onClick={() => {
                  setMonth(new Date());
                  setSelectedDay(getTodayStr());
                }}
              >
                Today
              </button>
              <button onClick={() => setMonth(new Date(year, m + 1, 1))} aria-label="Next month">
                <ChevronRight size={16} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <div className="calendar-legend-strip">
            <span>
              <i className="legend-dot solved" /> Solved on date
            </span>
            <span>
              <i className="legend-dot rev" /> Scheduled revision
            </span>
            <span>
              <i className="legend-dot projected-overdue" /> Overdue (projected to today)
            </span>
          </div>

          <div className="calendar-grid">
            {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => (
              <div className="calendar-weekday" key={d}>
                {d}
              </div>
            ))}
            {Array.from({ length: 42 }, (_, i) => {
              const dayOffset = i - start + 1;
              const cellDateObj = new Date(year, m, dayOffset, 12, 0, 0);
              const date = formatLocalDate(cellDateObj);
              const valid = dayOffset > 0 && dayOffset <= days;
              const num = cellDateObj.getDate();

              const solvedItems = calendarMode !== 'revisions' ? solvedByDate[date] || [] : [];
              const revItems = calendarMode !== 'solved' ? revisionsByDate[date] || [] : [];
              const isSelected = selectedDay === date;

              return (
                <div
                  key={date}
                  onClick={() => setSelectedDay(date)}
                  className={`calendar-day ${valid ? '' : 'outside'} ${
                    solvedItems.length || revItems.length ? 'has-solved' : ''
                  } ${isSelected ? 'selected-cal-day' : ''}`}
                >
                  <div className="cal-day-top">
                    <span>{num}</span>
                    {revItems.length > 0 && (
                      <em className="cal-rev-count" title={`${revItems.length} revisions`}>
                        ↻{revItems.length}
                      </em>
                    )}
                  </div>

                  {solvedItems.slice(0, 2).map((p) => (
                    <button
                      key={`s-${p.id}`}
                      className="calendar-problem"
                      title={`Solved: ${p.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenNotes(p);
                      }}
                    >
                      ✓ {p.title}
                    </button>
                  ))}

                  {revItems.slice(0, 2).map((p) => (
                    <button
                      key={`r-${p.id}`}
                      className={`calendar-problem revision-pill ${p.isProjected ? 'projected-overdue' : ''}`}
                      title={`${p.isProjected ? 'Overdue ' : ''}Revise (${p.stageMeta?.badge}): ${p.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartRevisionPractice(p);
                      }}
                    >
                      {p.isProjected ? '⚠️ ' : '↻ '}{p.title}
                    </button>
                  ))}

                  {solvedItems.length + revItems.length > 3 && (
                    <small className="cal-more-label">+{solvedItems.length + revItems.length - 3} more</small>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel calendar-aside day-inspector-panel">
          <div className="eyebrow">DAY INSPECTOR</div>
          <h2>
            {new Date(`${selectedDay}T12:00:00`).toLocaleDateString('en', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}
          </h2>

          <div className="inspector-section">
            <h4>
              <CheckCircle2 size={14} strokeWidth={1.5} color="#3FB950" /> Solved on this day ({selectedSolved.length})
            </h4>
            {selectedSolved.length === 0 ? (
              <p className="muted-copy">No problems initially solved on this date.</p>
            ) : (
              selectedSolved.map((p) => (
                <div key={p.id} className="inspector-item">
                  <div>
                    <b>{p.title}</b>
                    <small>
                      {p.platform} · {p.difficulty}
                    </small>
                  </div>
                  <div className="inspector-actions">
                    <button className="secondary-btn compact-btn" onClick={() => onOpenNotes(p)}>
                      Notes
                      {hasProblemNotes(p) && <i className="notes-dot" title="Saved notes or AI insight" />}
                    </button>
                    <button
                      className="primary-btn compact-btn"
                      onClick={() => (onPractice || onStartRevisionPractice)?.(p)}
                    >
                      <Play size={12} strokeWidth={1.5} /> Practice
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="inspector-section">
            <h4>
              <CalendarDays size={14} strokeWidth={1.5} color="#D29922" /> Scheduled Revisions (
              {selectedRevisions.length})
            </h4>
            {selectedRevisions.length === 0 ? (
              <p className="muted-copy">No revisions scheduled for this date.</p>
            ) : (
              selectedRevisions.map((p) => (
                <div key={p.id} className="inspector-item">
                  <div>
                    <b>{p.title}</b>
                    <small>{p.stageMeta?.title}</small>
                  </div>
                  <button className="primary-btn compact-btn" onClick={() => onStartRevisionPractice(p)}>
                    <Play size={12} strokeWidth={1.5} /> Revise
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );
}

export function RevisionCelebrationModal({ data, onClose }) {
  if (!data) return null;
  const { problem, completedStageMeta, stageMeta, nextReviewDate, streak } = data;

  return (
    <div
      className="modal-backdrop celebration-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="celebration-modal">
        <button className="icon-btn celebration-close" onClick={onClose}>
          <X size={16} strokeWidth={1.5} />
        </button>

        <div className="fire-orb-wrap">
          <div className="fire-orb-core">
            <Flame size={28} strokeWidth={1.5} />
          </div>
        </div>

        <div className="celebration-kicker">
          <Trophy size={13} strokeWidth={1.5} /> REVISION COMPLETE
        </div>
        <h2>Checkpoint cleared</h2>
        <p className="celebration-sub">
          You revised <b>{problem.title}</b> and cleared its{' '}
          <span>{completedStageMeta?.title || 'Spaced Repetition'}</span> stage.
        </p>

        <div className="celebration-stats-row">
          <div className="c-stat-box">
            <small>NEXT STAGE</small>
            <b>{stageMeta?.title || 'Mastered'}</b>
          </div>
          <div className="c-stat-box">
            <small>NEXT REMINDER</small>
            <b>{nextReviewDate || 'None — mastered'}</b>
          </div>
          <div className="c-stat-box">
            <small>ACTIVE STREAK</small>
            <b>{Math.max(1, streak)}d</b>
          </div>
        </div>

        <button className="primary-btn celebration-cta" onClick={onClose}>
          Continue
        </button>
      </div>
    </div>
  );
}

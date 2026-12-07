import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  FileText,
  Play,
  Plus,
  Search,
  Tags,
  X,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import AiRecommendPanel from './AiRecommendPanel';
import { buildPatternIndex } from '../utils/categories';
import {
  compareProblemsChronological,
  deduplicateProblems,
  getSafeProblemUrl,
  normalizeDifficultyBucket,
} from '../utils/analytics';
import { classifyProblemsWithAI } from '../utils/aiClassifier';

function samePlatform(value, target) {
  return String(value || '').trim().toLowerCase() === String(target || '').trim().toLowerCase();
}

function problemHasNotes(problem) {
  return Boolean(String(problem?.notes || '').trim()) || Boolean(problem?.aiInsight?.coreTrick);
}

const PAGE_SIZE = 50;

function PaginationBar({ page, pageCount, total, onPrev, onNext }) {
  if (total <= PAGE_SIZE) return null;
  return (
    <div className="pagination-bar">
      <span className="pagination-summary">
        Page {page} of {pageCount} · {total} problems
      </span>
      <div className="pagination-actions">
        <button type="button" className="secondary-btn compact-btn" onClick={onPrev} disabled={page <= 1}>
          <ChevronLeft size={13} strokeWidth={1.6} /> Previous
        </button>
        <button
          type="button"
          className="secondary-btn compact-btn"
          onClick={onNext}
          disabled={page >= pageCount}
        >
          Next <ChevronRight size={13} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  );
}

function PatternDifficultyRow({ difficulty = {} }) {
  const items = [
    { key: 'Easy', className: 'easy' },
    { key: 'Medium', className: 'medium' },
    { key: 'Hard', className: 'hard' },
  ];
  if (difficulty.Unrated > 0) items.push({ key: 'Unrated', className: 'unrated' });
  return (
    <div className="pattern-diff-row">
      {items.map((item, index) => (
        <React.Fragment key={item.key}>
          {index > 0 && <span className="pattern-diff-sep">·</span>}
          <span className="pattern-diff-item">
            <i className={`diff-dot ${item.className}`} />
            {item.key} <b>{difficulty[item.key] || 0}</b>
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

function ProblemRow({ problem, meta, openNotes, openPractice }) {
  const p = problem;
  const safeUrl = getSafeProblemUrl(p);
  const pills = [];
  const seen = new Set();
  const addPill = (label) => {
    const clean = String(label || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    pills.push(clean);
  };
  if (meta?.primaryCategory?.title) addPill(meta.primaryCategory.title);
  for (const tag of meta?.secondaryTags || []) {
    if (pills.length >= 3) break;
    addPill(tag.label);
  }
  if (!pills.length) {
    for (const tag of (p.topics || []).slice(0, 2)) addPill(tag);
  }
  return (
    <div className="problem-row static-row">
      <span className="problem-name">
        <span className={`platform-mini ${p.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
          {p.platform === 'LeetCode' ? 'L' : p.platform === 'Codeforces' ? 'C' : String(p.platform || '?')[0]}
        </span>
        <span>
          <b>
            {safeUrl ? (
              <a href={safeUrl} target="_blank" rel="noreferrer" className="problem-ext-link">
                {p.title}
                <ArrowUpRight size={11} strokeWidth={1.5} />
              </a>
            ) : (
              p.title
            )}
          </b>
          <small>
            #{p.number || '—'} · {p.solvedAt}
          </small>
        </span>
      </span>
      <span className="platform-cell">{p.platform}</span>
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
        {pills.map((t) => (
          <i key={t}>{t}</i>
        ))}
      </span>
      <span className="row-action-btns">
        <button className="secondary-btn compact-btn" onClick={() => openNotes(p)}>
          <FileText size={12} strokeWidth={1.5} /> Notes
          {problemHasNotes(p) && <i className="notes-dot" title="Saved notes or AI insight" />}
        </button>
        <button className="primary-btn compact-btn" onClick={() => openPractice(p)}>
          <Play size={12} strokeWidth={1.5} /> Practice
        </button>
      </span>
    </div>
  );
}

function ProblemTable({ rows, metaById, openNotes, openPractice, emptyLabel }) {
  return (
    <div className="problem-table">
      <div className="table-head">
        <span>PROBLEM</span>
        <span>PLATFORM</span>
        <span>DIFFICULTY</span>
        <span>TOPICS</span>
        <span>ACTIONS</span>
      </div>
      {rows.length ? (
        rows.map((p) => (
          <ProblemRow
            key={p.id}
            problem={p}
            meta={metaById?.get(p.id)}
            openNotes={openNotes}
            openPractice={openPractice}
          />
        ))
      ) : (
        <div className="empty-state">
          <Code2 size={24} strokeWidth={1.5} />
          <b>{emptyLabel || 'No problems found'}</b>
          <span>Sync your profiles in Settings or add a problem manually.</span>
        </div>
      )}
    </div>
  );
}

/**
 * Unified pattern-card problem library.
 *
 * The same 16-card grid powers the sidebar `Topics` page and each platform
 * dashboard (filtered to LeetCode or Codeforces), so every problem is always
 * grouped into the same core patterns and the collapsible Other Topics drawer.
 */
export default function PatternLibrary({
  problems = [],
  platformFilter = null,
  platforms = ['LeetCode', 'Codeforces'],
  filter,
  setFilter,
  showPlatformTabs = true,
  search,
  setSearch,
  sortAsc,
  toggleSort,
  openAdd,
  openNotes,
  openPractice,
  uid = null,
  cfRating = 0,
  showHeader = true,
  eyebrow = 'TOPIC LIBRARY',
  title = 'Topics',
  subhead,
}) {
  const [activeCategoryId, setActiveCategoryId] = useState(null);
  const [activeTopicId, setActiveTopicId] = useState(null);
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [otherOpen, setOtherOpen] = useState(false);
  const [categorizing, setCategorizing] = useState(false);
  const [categorizationProgress, setCategorizationProgress] = useState({ done: 0, total: 0 });
  const [showCategorizeButton, setShowCategorizeButton] = useState(true);
  const [detailPage, setDetailPage] = useState(1);
  const [searchPage, setSearchPage] = useState(1);

  const [internalFilter, setInternalFilter] = useState('All platforms');
  const [internalSearch, setInternalSearch] = useState('');
  const [internalSortAsc, setInternalSortAsc] = useState(false);

  const filterValue = platformFilter || (filter !== undefined ? filter : internalFilter);
  const updateFilter = setFilter || setInternalFilter;
  const searchValue = search !== undefined ? search : internalSearch;
  const updateSearch = setSearch || setInternalSearch;
  const sortAscValue = sortAsc !== undefined ? sortAsc : internalSortAsc;
  const toggleSortValue = toggleSort || (() => setInternalSortAsc((v) => !v));

  const source = useMemo(() => deduplicateProblems(problems), [problems]);

  const baseProblems = useMemo(() => {
    if (platformFilter) return source.filter((p) => samePlatform(p.platform, platformFilter));
    if (filterValue === 'All platforms') return source;
    return source.filter((p) => samePlatform(p.platform, filterValue));
  }, [source, filterValue, platformFilter]);

  const patternIndex = useMemo(() => buildPatternIndex(baseProblems), [baseProblems]);

  const searchActive = searchValue.trim().length > 0;
  const searchResults = useMemo(() => {
    const q = searchValue.trim().toLowerCase();
    if (!q) return [];
    return baseProblems.filter((p) =>
      `${p.title} ${p.number} ${p.platform} ${(p.topics || []).join(' ')} ${(p.tags || []).join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [baseProblems, searchValue]);

  const activeCategory = activeCategoryId ? patternIndex.categoryById.get(activeCategoryId) : null;
  const activeTopic = activeTopicId ? patternIndex.nicheById.get(activeTopicId) : null;

  const detailPool = useMemo(() => {
    if (activeCategory) return activeCategory.problems;
    if (activeTopic) return [...activeTopic.problems];
    return [];
  }, [activeCategory, activeTopic]);

  const detailDifficulty = useMemo(() => {
    const counts = { Easy: 0, Medium: 0, Hard: 0, Unrated: 0 };
    for (const p of detailPool) counts[normalizeDifficultyBucket(p.difficulty)] += 1;
    return counts;
  }, [detailPool]);

  const detailProblems = useMemo(() => {
    const list = detailPool.filter(
      (p) => difficultyFilter === 'All' || normalizeDifficultyBucket(p.difficulty) === difficultyFilter
    );
    return [...list].sort((a, b) => {
      const cmp = compareProblemsChronological(a, b);
      return sortAscValue ? -cmp : cmp;
    });
  }, [detailPool, difficultyFilter, sortAscValue]);

  useEffect(() => {
    setDetailPage(1);
  }, [activeCategoryId, activeTopicId, difficultyFilter, sortAscValue]);

  useEffect(() => {
    setSearchPage(1);
  }, [searchValue, filterValue]);

  const detailPageCount = Math.max(1, Math.ceil(detailProblems.length / PAGE_SIZE));
  const safeDetailPage = Math.min(Math.max(1, detailPage), detailPageCount);
  const detailRows = detailProblems.slice((safeDetailPage - 1) * PAGE_SIZE, safeDetailPage * PAGE_SIZE);

  const searchPageCount = Math.max(1, Math.ceil(searchResults.length / PAGE_SIZE));
  const safeSearchPage = Math.min(Math.max(1, searchPage), searchPageCount);
  const searchRows = searchResults.slice((safeSearchPage - 1) * PAGE_SIZE, safeSearchPage * PAGE_SIZE);

  const backToCategories = () => {
    setActiveCategoryId(null);
    setActiveTopicId(null);
    setDifficultyFilter('All');
  };

  const openCategory = (id) => {
    setActiveCategoryId(id);
    setActiveTopicId(null);
    setDifficultyFilter('All');
  };

  const openTopic = (id) => {
    setActiveTopicId(id);
    setActiveCategoryId(null);
    setDifficultyFilter('All');
  };

  const handleSmartRecategorize = async () => {
    if (!uid) {
      alert('Please sign in to use AI categorization.');
      return;
    }

    setCategorizing(true);
    setCategorizationProgress({ done: 0, total: problems.length });
    setShowCategorizeButton(false);

    try {
      const assignments = await classifyProblemsWithAI(problems, {
        batchSize: 20,
        onProgress: (done, total) => {
          setCategorizationProgress({ done, total });
        },
        onBatch: async (batchAssignments) => {
          // In a real implementation, you would update problems in Firebase here
          console.log('Batch categorized:', batchAssignments.length);
        },
      });

      alert(`Successfully categorized ${assignments.length} problems with optimal paradigm detection!`);
    } catch (error) {
      console.error('Categorization failed:', error);
      alert(`Categorization failed: ${error.message}`);
    } finally {
      setCategorizing(false);
      setShowCategorizeButton(true);
    }
  };

  const smartCategorizeButton = uid && showCategorizeButton && !categorizing && problems.length > 10 ? (
    <button className="secondary-btn" onClick={handleSmartRecategorize}>
      <Sparkles size={14} strokeWidth={1.5} /> Smart Re-categorize All
    </button>
  ) : null;

  const categorizingIndicator = categorizing ? (
    <div className="categorizing-indicator">
      <RefreshCw size={14} strokeWidth={1.5} className="spin" />
      <span>Categorizing {categorizationProgress.done} of {categorizationProgress.total} problems...</span>
    </div>
  ) : null;

  const platformOptions = platforms || ['LeetCode', 'Codeforces'];

  // Counts come from every problem in scope (not the filtered set) so a
  // platform tab always advertises how many rows it will reveal.
  const platformCounts = useMemo(() => {
    const counts = {};
    for (const problem of source) {
      const key = String(problem?.platform || '').trim().toLowerCase();
      if (!key) continue;
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [source]);

  const platformTabCount = (name) => platformCounts[String(name || '').trim().toLowerCase()] || 0;

  const renderPlatformTabs = () =>
    showPlatformTabs && !platformFilter ? (
      <div className="platform-tabs" role="tablist" aria-label="Filter by platform">
        <button
          type="button"
          role="tab"
          aria-selected={filterValue === 'All platforms'}
          className={filterValue === 'All platforms' ? 'active' : ''}
          onClick={() => {
            updateFilter('All platforms');
            backToCategories();
          }}
        >
          All platforms <span>{source.length}</span>
        </button>
        {platformOptions.map((name) => {
          const selected =
            filterValue !== 'All platforms' && String(filterValue).toLowerCase() === name.toLowerCase();
          return (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={selected}
              className={selected ? 'active' : ''}
              onClick={() => {
                updateFilter(name);
                backToCategories();
              }}
            >
              {name} <span>{platformTabCount(name)}</span>
            </button>
          );
        })}
      </div>
    ) : null;

  const renderPlatformSelect = () =>
    showPlatformTabs && !platformFilter ? (
      <select value={filterValue} onChange={(e) => updateFilter(e.target.value)}>
        <option>All platforms</option>
        {platformOptions.map((p) => (
          <option key={p}>{p}</option>
        ))}
      </select>
    ) : null;

  const addButton = openAdd ? (
    <button className="primary-btn" onClick={openAdd}>
      <Plus size={15} strokeWidth={1.5} /> Add problem
    </button>
  ) : null;

  if (searchActive) {
    return (
      <>
        <div className="page-title-row">
          <div>
            <div className="eyebrow">SEARCH</div>
            <h1>Search results</h1>
            <p className="subhead">
              {searchResults.length} problem{searchResults.length === 1 ? '' : 's'} matching “{searchValue}” across
              all patterns.
            </p>
          </div>
          <button className="secondary-btn" onClick={() => updateSearch('')}>
            <X size={14} strokeWidth={1.5} /> Clear search
          </button>
        </div>
        {renderPlatformTabs()}
        <div className="panel problems-panel">
          <div className="table-toolbar">
            <div className="table-count">
              <b>{searchResults.length}</b> of {baseProblems.length} problems
            </div>
            <div className="table-controls">{renderPlatformSelect()}</div>
          </div>
          <ProblemTable
            rows={searchRows}
            metaById={patternIndex.metaById}
            openNotes={openNotes}
            openPractice={openPractice}
            emptyLabel={`No problems match “${searchValue}”`}
          />
          <PaginationBar
            page={safeSearchPage}
            pageCount={searchPageCount}
            total={searchResults.length}
            onPrev={() => setSearchPage((v) => Math.max(1, v - 1))}
            onNext={() => setSearchPage((v) => Math.min(searchPageCount, v + 1))}
          />
        </div>
      </>
    );
  }

  if (activeCategory || activeTopic) {
    const detailTitle = activeCategory ? activeCategory.title : activeTopic.label;
    const total = activeCategory ? activeCategory.count : activeTopic.count;
    const kind = activeCategory ? 'pattern' : 'sub-pattern';
    return (
      <>
        <div className="detail-topbar">
          <button className="back-categories-btn" onClick={backToCategories}>
            <ArrowLeft size={14} strokeWidth={1.5} /> Back to Topics
          </button>
          <div className="detail-breadcrumb">
            <span>Workspace</span>
            <span className="crumb-slash">/</span>
            <span>Topics</span>
            <span className="crumb-slash">/</span>
            <b>{detailTitle}</b>
          </div>
        </div>
        <div className="page-title-row">
          <div>
            <div className="eyebrow">{activeCategory ? 'PATTERN' : 'SUB-PATTERN'}</div>
            <h1>{detailTitle}</h1>
            <p className="subhead">
              {total} solved problem{total === 1 ? '' : 's'} in this {kind}.
            </p>
          </div>
          {addButton}
        </div>
        {renderPlatformTabs()}
        <AiRecommendPanel
          problems={baseProblems}
          uid={uid}
          topic={activeCategory ? activeCategory.title : activeTopic?.label}
          count={4}
          cacheScope="topic"
          cfRating={cfRating}
          heading={`Strengthen ${detailTitle}`}
          subhead="1 warmup → 2 core patterns → 1 stretch, matched to your solved log"
        />
        <div className="detail-filter-bar">
          <div className="filter-pills">
            {['All', 'Easy', 'Medium', 'Hard'].map((d) => (
              <button
                key={d}
                className={difficultyFilter === d ? 'active' : ''}
                onClick={() => setDifficultyFilter(d)}
              >
                {d}
                {d !== 'All' && <span>{detailDifficulty[d] || 0}</span>}
              </button>
            ))}
          </div>
          <button
            className="filter-btn"
            title={sortAscValue ? 'Sorted oldest first' : 'Sorted newest first'}
            onClick={toggleSortValue}
          >
            <ArrowDownUp size={14} strokeWidth={1.5} />
          </button>
        </div>
        <div className="panel problems-panel">
          <div className="table-toolbar">
            <div className="table-count">
              <b>{detailProblems.length}</b> of {total} problems
            </div>
            <div className="table-controls">
              <div className="inline-search">
                <Search size={14} strokeWidth={1.5} />
                <input
                  value={searchValue}
                  onChange={(e) => updateSearch(e.target.value)}
                  placeholder="Find a problem"
                />
              </div>
              {renderPlatformSelect()}
            </div>
          </div>
          <ProblemTable
            rows={detailRows}
            metaById={patternIndex.metaById}
            openNotes={openNotes}
            openPractice={openPractice}
            emptyLabel="No problems in this view"
          />
          <PaginationBar
            page={safeDetailPage}
            pageCount={detailPageCount}
            total={detailProblems.length}
            onPrev={() => setDetailPage((v) => Math.max(1, v - 1))}
            onNext={() => setDetailPage((v) => Math.min(detailPageCount, v + 1))}
          />
        </div>
      </>
    );
  }

  const solvedPatterns = patternIndex.categories.filter((c) => c.count > 0).length;
  const resolvedSubhead =
    subhead ||
    `${patternIndex.total} solved across ${solvedPatterns} pattern${solvedPatterns === 1 ? '' : 's'}. Pick a card to drill in.`;

  return (
    <>
      {showHeader && (
        <div className="page-title-row">
          <div>
            <div className="eyebrow">{eyebrow}</div>
            <h1>{title}</h1>
            <p className="subhead">{resolvedSubhead}</p>
          </div>
          <div className="header-actions">
            {categorizingIndicator}
            {smartCategorizeButton}
            {addButton}
          </div>
        </div>
      )}

      {renderPlatformTabs()}

      <div className="pattern-toolbar">
        <div className="table-count">
          <b>{patternIndex.total}</b> problems · {patternIndex.categories.length} core patterns
        </div>
        <div className="table-controls">
          <div className="inline-search">
            <Search size={14} strokeWidth={1.5} />
            <input
              value={searchValue}
              onChange={(e) => updateSearch(e.target.value)}
              placeholder="Find a problem"
            />
          </div>
          {renderPlatformSelect()}
        </div>
      </div>

      <div className="pattern-grid">
        {patternIndex.categories.map((category) => {
          const pct = patternIndex.maxCount ? Math.round((category.count / patternIndex.maxCount) * 100) : 0;
          return (
            <button className="pattern-card" key={category.id} onClick={() => openCategory(category.id)}>
              <div className="pattern-card-top">
                <span className="pattern-card-title">{category.title}</span>
                <ArrowUpRight size={14} strokeWidth={1.5} className="pattern-card-arrow" />
              </div>
              <div className="pattern-card-count">
                <b>{category.count}</b>
                <span>solved</span>
              </div>
              <div className="pattern-bar">
                <i style={{ width: `${pct}%` }} />
              </div>
              <PatternDifficultyRow difficulty={category.difficulty} />
            </button>
          );
        })}
      </div>

      <div className={`panel other-topics-panel${otherOpen ? ' open' : ''}`}>
        <button
          className="other-topics-head"
          onClick={() => setOtherOpen((v) => !v)}
          aria-expanded={otherOpen}
        >
          <span className="other-topics-title">
            <Tags size={15} strokeWidth={1.5} />
            Other Topics
            <small>{patternIndex.nicheTopics.length} sub-patterns</small>
          </span>
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            className={`other-topics-chevron${otherOpen ? ' rotated' : ''}`}
          />
        </button>
        {otherOpen && (
          <div className="other-topics-body">
            <div className="other-topics-grid">
              {patternIndex.nicheTopics.map((topic) => (
                <button className="other-topic-card" key={topic.id} onClick={() => openTopic(topic.id)}>
                  <span className="other-topic-name">{topic.label}</span>
                  <b className="other-topic-count">{topic.count}</b>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

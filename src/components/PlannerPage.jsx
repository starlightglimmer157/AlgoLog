import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Check,
  ClipboardList,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildNeetCodePlan,
  computePlannerProgress,
  detectNeetCodeRoadmap,
  extractPlanFromImage,
  extractPlanFromPdf,
  extractPlanFromSpreadsheet,
  extractPlanFromUrl,
  leetcodeSlugFromUrl,
  plannerPracticeUrl,
} from '../utils/planner';

const SOURCE_TABS = [
  { id: 'url', label: 'Website URL', icon: Link2, accept: '' },
  { id: 'sheet', label: 'Excel / CSV', icon: ClipboardList, accept: '.xlsx,.xls,.csv' },
  { id: 'pdf', label: 'PDF', icon: FileText, accept: 'application/pdf' },
  { id: 'image', label: 'Image', icon: ImageIcon, accept: 'image/png,image/jpeg,image/webp' },
];

function formatImportedDate(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleDateString();
  } catch {
    return '';
  }
}

function plannerItemToProblem(item) {
  const url = plannerPracticeUrl(item);
  return {
    id: item.matchedProblemId || `plan-${item.id}`,
    title: item.title,
    platform: item.platform,
    difficulty: item.difficulty || 'Unrated',
    number: item.number || '',
    url,
    sourceId: item.platform === 'LeetCode' ? leetcodeSlugFromUrl(url) : undefined,
    topics: item.topic ? [item.topic] : [],
    notes: '',
    savedCode: '',
    savedLang: 'cpp',
  };
}

export function PlannerProgressCard({ plan, problems, onOpen }) {
  const progress = useMemo(() => computePlannerProgress(plan, problems), [plan, problems]);

  if (!plan) {
    return (
      <section className="panel planner-mini">
        <div className="panel-heading">
          <div>
            <h2>Study plan</h2>
            <p>Track any DSA roadmap, link, sheet, PDF, or image</p>
          </div>
        </div>
        <div className="planner-mini-empty">
          <ClipboardList size={20} strokeWidth={1.4} />
          <p>No active plan yet. Paste any tracker URL or upload an Excel, PDF, or screenshot.</p>
          <button className="secondary-btn compact-btn" onClick={onOpen}>
            <Upload size={12} strokeWidth={1.6} /> Import a plan
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="panel planner-mini">
      <div className="panel-heading">
        <div>
          <h2>Study plan</h2>
          <p>{plan.name || 'Active plan'}</p>
        </div>
        <button className="more-btn" onClick={onOpen}>
          Open <ArrowUpRight size={13} strokeWidth={1.5} />
        </button>
      </div>
      <div className="planner-mini-progress">
        <div>
          <b>
            {progress.completed}
            <span>/{progress.total}</span>
          </b>
          <small>problems completed</small>
        </div>
        <div className="planner-mini-pct">{progress.percent}%</div>
      </div>
      <div className="progress-track">
        <i style={{ width: `${progress.percent}%` }} />
      </div>
      <div className="planner-mini-next">
        {progress.groups
          .flatMap((group) => group.items)
          .filter((item) => !item.solved)
          .slice(0, 3)
          .map((item) => (
            <div className="planner-mini-next-row" key={item.id}>
              <span className={`platform-mini ${item.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                {item.platform === 'LeetCode' ? 'L' : item.platform === 'Codeforces' ? 'C' : '•'}
              </span>
              <span>{item.title}</span>
              <small>{item.topic}</small>
            </div>
          ))}
        {progress.pending === 0 && progress.total > 0 && (
          <p className="planner-mini-done">
            <Check size={13} strokeWidth={1.8} /> Every problem imported is solved.
          </p>
        )}
      </div>
    </section>
  );
}

export default function PlannerPage({ plan, problems, onSavePlan, onDeletePlan, onOpenPractice }) {
  const [importOpen, setImportOpen] = useState(false);
  const [quickUrl, setQuickUrl] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState('');
  const quickFileRef = useRef(null);

  const progress = useMemo(() => computePlannerProgress(plan, problems), [plan, problems]);

  const nextUp = useMemo(
    () => progress.items.filter((item) => !item.solved).slice(0, 3),
    [progress.items]
  );

  const saveRoadmap = (variant) => {
    const built = buildNeetCodePlan(variant);
    onSavePlan?.({
      id: `plan-${Date.now()}`,
      name: built.name,
      source: built.source,
      createdAt: new Date().toISOString(),
      items: built.items,
    });
    setQuickError('');
  };

  const handleQuickUrlConnect = async () => {
    const trimmed = quickUrl.trim();
    if (!trimmed) return;
    const variant = detectNeetCodeRoadmap(trimmed);
    if (variant) {
      saveRoadmap(variant);
      setQuickUrl('');
      return;
    }
    setQuickBusy(true);
    setQuickError('');
    try {
      const extracted = await extractPlanFromUrl(trimmed);
      if (!extracted.items.length) throw new Error('No problems found on that link.');
      onSavePlan?.({
        id: `plan-${Date.now()}`,
        name: extracted.name || 'Imported Web Plan',
        source: `url · ${trimmed.slice(0, 80)}`,
        createdAt: new Date().toISOString(),
        items: extracted.items,
      });
      setQuickUrl('');
    } catch (err) {
      setQuickError(err?.message || 'Could not auto-connect that URL.');
    } finally {
      setQuickBusy(false);
    }
  };

  const handleQuickFileUpload = async (file) => {
    if (!file) return;
    setQuickBusy(true);
    setQuickError('');
    try {
      const name = (file.name || '').toLowerCase();
      const type = (file.type || '').toLowerCase();
      let extracted;
      let kind = 'file';
      if (type.startsWith('image/') || /\.(png|jpe?g|webp)$/.test(name)) {
        extracted = await extractPlanFromImage(file);
        kind = 'image';
      } else if (type === 'application/pdf' || name.endsWith('.pdf')) {
        extracted = await extractPlanFromPdf(file);
        kind = 'pdf';
      } else {
        extracted = await extractPlanFromSpreadsheet(file);
        kind = 'spreadsheet';
      }
      if (!extracted.items.length) throw new Error('No problems recognized in that file.');
      onSavePlan?.({
        id: `plan-${Date.now()}`,
        name: extracted.name || file.name,
        source: `${kind} · ${file.name}`,
        createdAt: new Date().toISOString(),
        items: extracted.items,
      });
    } catch (err) {
      setQuickError(err?.message || 'Could not recognize problems from that file.');
    } finally {
      setQuickBusy(false);
    }
  };

  return (
    <>
      <div className="page-title-row">
        <div>
          <div className="eyebrow">STUDY PLAN</div>
          <h1>{plan?.name || 'Planner'}</h1>
          <p className="subhead">
            {plan
              ? `${progress.total} imported problems · ${progress.completed} auto-matched to your solved log.`
              : 'Connect any DSA roadmap URL, Excel/CSV sheet, PDF, or screenshot and auto-track every topic.'}
          </p>
        </div>
        <div className="planner-head-actions">
          {plan && (
            <button className="secondary-btn" onClick={() => setImportOpen(true)}>
              <RefreshCw size={14} strokeWidth={1.5} /> Re-import
            </button>
          )}
          <button className="primary-btn" onClick={() => setImportOpen(true)}>
            <Upload size={15} strokeWidth={1.5} /> Import DSA plan
          </button>
        </div>
      </div>

      <section className="panel neetcode-picker">
        <div className="neetcode-picker-head">
          <div>
            <h2>
              <BookOpen size={15} strokeWidth={1.6} /> Connect any tracker, sheet, PDF, or image
            </h2>
            <p>
              Paste any roadmap link (Striver A2Z, NeetCode, Blind 75, GitHub list) or upload an Excel/CSV, PDF, or
              screenshot. Your synced LeetCode and Codeforces solves match automatically.
            </p>
          </div>
        </div>

        <div className="neetcode-option-grid">
          <div className="neetcode-url-option" style={{ gridColumn: '1 / -1' }}>
            <input
              type="url"
              placeholder="Paste ANY tracker URL (Striver A2Z, NeetCode, Blind 75, blog, GitHub)…"
              value={quickUrl}
              disabled={quickBusy}
              onChange={(e) => {
                setQuickUrl(e.target.value);
                setQuickError('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleQuickUrlConnect()}
            />
            <button
              type="button"
              className="primary-btn compact-btn"
              disabled={quickBusy || !quickUrl.trim()}
              onClick={handleQuickUrlConnect}
            >
              {quickBusy ? <Loader2 size={12} className="spin" /> : <Link2 size={12} strokeWidth={1.6} />}
              {quickBusy ? 'Connecting…' : 'Connect Link'}
            </button>
            <input
              ref={quickFileRef}
              type="file"
              accept=".xlsx,.xls,.csv,.pdf,image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                handleQuickFileUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="secondary-btn compact-btn"
              disabled={quickBusy}
              onClick={() => quickFileRef.current?.click()}
            >
              <Upload size={12} strokeWidth={1.6} /> Upload Excel / PDF / Image
            </button>
          </div>

          <button type="button" className="neetcode-option" onClick={() => saveRoadmap('150')} disabled={quickBusy}>
            <Target size={16} strokeWidth={1.6} />
            <b>NeetCode 150</b>
            <small>Instant preset · 18 topics</small>
          </button>
          <button type="button" className="neetcode-option" onClick={() => saveRoadmap('250')} disabled={quickBusy}>
            <Target size={16} strokeWidth={1.6} />
            <b>NeetCode 250</b>
            <small>Extended preset · 18 topics</small>
          </button>
        </div>

        {quickError && <div className="sync-message error">{quickError}</div>}
      </section>

      {nextUp.length > 0 && (
        <section className="panel planner-next-panel">
          <div className="planner-group-head">
            <h3>Next up</h3>
            <span>{nextUp.length} unsolved</span>
          </div>
          <div className="planner-next-rows">
            {nextUp.map((item) => {
              const href = plannerPracticeUrl(item);
              return (
                <div className="planner-next-row" key={item.id}>
                  <span className={`platform-mini ${item.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                    {item.platform === 'LeetCode' ? 'L' : 'C'}
                  </span>
                  <span className="planner-next-meta">
                    <b>{item.title}</b>
                    <small>
                      {item.topic} · {item.difficulty || 'Unrated'}
                    </small>
                  </span>
                  <span className="planner-row-actions">
                    <a className="secondary-btn compact-btn" href={href} target="_blank" rel="noreferrer">
                      Open <ArrowUpRight size={12} strokeWidth={1.6} />
                    </a>
                    <button
                      type="button"
                      className="primary-btn compact-btn"
                      onClick={() => onOpenPractice?.(plannerItemToProblem(item))}
                    >
                      <Play size={12} strokeWidth={1.6} /> Practice Arena
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {!plan ? (
        <div className="panel planner-empty">
          <ClipboardList size={26} strokeWidth={1.4} />
          <b>No active plan</b>
          <p>
            Bring any roadmap — a website link, an Excel/CSV sheet, a PDF, or a screenshot. The planner extracts every
            topic and checks off everything you already solved on LeetCode and Codeforces.
          </p>
          <button className="primary-btn" onClick={() => setImportOpen(true)}>
            <Upload size={15} strokeWidth={1.5} /> Import DSA plan
          </button>
        </div>
      ) : (
        <>
          <section className="panel planner-progress-panel">
            <div className="planner-progress-head">
              <div>
                <div className="planner-progress-value">
                  {progress.completed}
                  <span>/{progress.total}</span>
                </div>
                <small>
                  {progress.percent}% complete · {progress.pending} remaining
                  {plan.source ? ` · from ${plan.source}` : ''}
                  {plan.createdAt ? ` · imported ${formatImportedDate(plan.createdAt)}` : ''}
                </small>
              </div>
              <button className="secondary-btn compact-btn" onClick={() => onDeletePlan?.()}>
                <Trash2 size={12} strokeWidth={1.5} /> Delete plan
              </button>
            </div>
            <div className="progress-track">
              <i style={{ width: `${progress.percent}%` }} />
            </div>
          </section>

          {progress.groups.map((group) => (
            <section className="panel planner-group" key={group.topic}>
              <div className="planner-group-head">
                <h3>
                  {group.topic}: {group.completed}/{group.items.length}
                </h3>
                <span>{Math.round((group.completed / group.items.length) * 100)}%</span>
              </div>
              <div className="progress-track planner-group-track">
                <i style={{ width: `${Math.round((group.completed / group.items.length) * 100)}%` }} />
              </div>
              <div className="planner-rows">
                {group.items.map((item) => {
                  const href = plannerPracticeUrl(item);
                  return (
                    <div className={`planner-row${item.solved ? ' solved' : ''}`} key={item.id}>
                      <span className="planner-check" aria-hidden="true">
                        {item.solved ? <Check size={12} strokeWidth={2} /> : null}
                      </span>
                      <span className="planner-row-title">
                        <b>
                          {href ? (
                            <a href={href} target="_blank" rel="noreferrer">
                              {item.title}
                            </a>
                          ) : (
                            item.title
                          )}
                        </b>
                        <small>
                          {[item.platform, item.difficulty, item.number ? `#${item.number}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </span>
                      <span className="planner-row-state">{item.solved ? 'Completed' : 'Todo'}</span>
                      <span className="planner-row-actions">
                        {href && (
                          <a
                            className={`compact-btn ${item.solved ? 'secondary-btn' : 'primary-btn'}`}
                            href={href}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <Play size={12} strokeWidth={1.6} /> {item.solved ? 'Revisit' : 'Practice'}
                          </a>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}

      {importOpen && (
        <ImportPlanModal
          existingPlan={plan}
          onClose={() => setImportOpen(false)}
          onImport={(result, mode) => {
            const items = mode === 'append' && plan ? [...plan.items, ...result.items] : result.items;
            onSavePlan({
              id: plan && mode === 'append' ? plan.id : `plan-${Date.now()}`,
              name: result.name || plan?.name || 'Imported DSA plan',
              source: result.source,
              createdAt: new Date().toISOString(),
              items,
            });
            setImportOpen(false);
          }}
        />
      )}
    </>
  );
}

function ImportPlanModal({ existingPlan, onClose, onImport }) {
  const [tab, setTab] = useState('url');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [url, setUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const inputRef = useRef(null);

  const activeTab = SOURCE_TABS.find((t) => t.id === tab) || SOURCE_TABS[0];

  const ingestFile = async (file) => {
    if (!file) return;
    setBusy(true);
    setError('');
    setResult(null);
    setFileName(file.name || '');
    try {
      let extracted;
      if (tab === 'image') extracted = await extractPlanFromImage(file);
      else if (tab === 'pdf') extracted = await extractPlanFromPdf(file);
      else extracted = await extractPlanFromSpreadsheet(file);
      if (!extracted.items.length) throw new Error('No problems found in that file. Try a clearer source.');
      setResult({ ...extracted, source: `${tab === 'sheet' ? 'spreadsheet' : tab} · ${file.name}` });
    } catch (err) {
      setError(err?.message || 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const ingestUrl = async () => {
    if (!url.trim()) return;
    const variant = detectNeetCodeRoadmap(url.trim());
    if (variant) {
      const built = buildNeetCodePlan(variant);
      setFileName('');
      setError('');
      setResult({ ...built, source: built.source });
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    setFileName('');
    try {
      const extracted = await extractPlanFromUrl(url.trim());
      if (!extracted.items.length) throw new Error('No problems found on that page.');
      setResult({ ...extracted, source: `url · ${url.trim().slice(0, 80)}` });
    } catch (err) {
      setError(err?.message || 'Could not read that page.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal import-modal">
        <div className="modal-heading">
          <div>
            <div className="detail-platform">IMPORT DSA PLAN</div>
            <h2>Bring any roadmap</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} strokeWidth={1.5} />
          </button>
        </div>

        <div className="import-tabs" role="tablist">
          {SOURCE_TABS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={tab === option.id}
                className={tab === option.id ? 'active' : ''}
                onClick={() => {
                  setTab(option.id);
                  setResult(null);
                  setError('');
                  setFileName('');
                }}
                disabled={busy}
              >
                <Icon size={13} strokeWidth={1.6} /> {option.label}
              </button>
            );
          })}
        </div>

        {tab === 'url' ? (
          <div className="import-url">
            <input
              type="url"
              placeholder="https://takeuforward.org/strivers-a2z-dsa-course/..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={busy}
            />
            <button className="primary-btn compact-btn" onClick={ingestUrl} disabled={busy || !url.trim()}>
              {busy ? <Loader2 size={13} className="spin" /> : <Link2 size={13} strokeWidth={1.6} />} Read page
            </button>
          </div>
        ) : (
          <div className="import-drop">
            <input
              ref={inputRef}
              type="file"
              accept={activeTab.accept}
              hidden
              onChange={(e) => {
                ingestFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <Upload size={20} strokeWidth={1.4} />
            <b>{fileName || `Choose a ${activeTab.label} file`}</b>
            <p>
              {tab === 'image' && 'PNG, JPG or WEBP screenshot of a problem sheet.'}
              {tab === 'pdf' && 'Multi-page PDF sheets are read page by page.'}
              {tab === 'sheet' && '.xlsx, .xls or .csv — arbitrary column headers are mapped automatically.'}
            </p>
            <button className="secondary-btn compact-btn" onClick={() => inputRef.current?.click()} disabled={busy}>
              Browse files
            </button>
          </div>
        )}

        {busy && (
          <div className="import-busy">
            <Loader2 size={15} className="spin" /> Reading your file…
          </div>
        )}

        {error && (
          <div className="ai-insight-error">
            <AlertTriangle size={14} strokeWidth={1.6} />
            <span>{error}</span>
          </div>
        )}

        {result && !busy && (
          <div className="import-preview">
            <div className="import-preview-head">
              <b>{result.name || 'Imported plan'}</b>
              <span>{result.items.length} problems</span>
            </div>
            <div className="import-preview-list">
              {result.items.slice(0, 6).map((item) => (
                <div className="import-preview-row" key={item.id}>
                  <span className={`platform-mini ${item.platform === 'LeetCode' ? 'mini-lc' : 'mini-cf'}`}>
                    {item.platform === 'LeetCode' ? 'L' : item.platform === 'Codeforces' ? 'C' : '•'}
                  </span>
                  <span>{item.title}</span>
                  <small>{item.topic}</small>
                </div>
              ))}
              {result.items.length > 6 && (
                <div className="import-preview-more">+{result.items.length - 6} more</div>
              )}
            </div>
            <div className="import-actions">
              {existingPlan && (
                <button className="secondary-btn" onClick={() => onImport(result, 'append')}>
                  Append to current plan
                </button>
              )}
              <button className="primary-btn" onClick={() => onImport(result, 'replace')}>
                {existingPlan ? 'Replace plan' : 'Add to planner'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
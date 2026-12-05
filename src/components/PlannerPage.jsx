import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ClipboardList,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  computePlannerProgress,
  extractPlanFromImage,
  extractPlanFromPdf,
  extractPlanFromSpreadsheet,
  extractPlanFromUrl,
  plannerPracticeUrl,
} from '../utils/planner';

const SOURCE_TABS = [
  { id: 'image', label: 'Image', icon: ImageIcon, accept: 'image/png,image/jpeg,image/webp' },
  { id: 'pdf', label: 'PDF', icon: FileText, accept: 'application/pdf' },
  { id: 'sheet', label: 'Excel / CSV', icon: ClipboardList, accept: '.xlsx,.xls,.csv' },
  { id: 'url', label: 'Website URL', icon: Link2, accept: '' },
];

function formatImportedDate(value) {
  if (!value) return '';
  try {
    return new Date(value).toLocaleDateString();
  } catch {
    return '';
  }
}

/** Compact active-plan card for the Dashboard. */
export function PlannerProgressCard({ plan, problems, onOpen }) {
  const progress = useMemo(() => computePlannerProgress(plan, problems), [plan, problems]);

  if (!plan) {
    return (
      <section className="panel planner-mini">
        <div className="panel-heading">
          <div>
            <h2>Study plan</h2>
            <p>Track an imported DSA roadmap</p>
          </div>
        </div>
        <div className="planner-mini-empty">
          <ClipboardList size={20} strokeWidth={1.4} />
          <p>No active plan yet. Import a sheet from an image, PDF, spreadsheet or website.</p>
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

/** Full Planner workspace page. */
export default function PlannerPage({ plan, problems, onSavePlan, onDeletePlan }) {
  const [importOpen, setImportOpen] = useState(false);
  const progress = useMemo(() => computePlannerProgress(plan, problems), [plan, problems]);

  return (
    <>
      <div className="page-title-row">
        <div>
          <div className="eyebrow">STUDY PLAN</div>
          <h1>{plan?.name || 'Planner'}</h1>
          <p className="subhead">
            {plan
              ? `${progress.total} imported problems · ${progress.completed} auto-matched to your solved log.`
              : 'Import a DSA roadmap from an image, PDF, spreadsheet or website and track it against your solves.'}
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

      {!plan ? (
        <div className="panel planner-empty">
          <ClipboardList size={26} strokeWidth={1.4} />
          <b>No active plan</b>
          <p>
            Bring any roadmap — a screenshot of a sheet, a PDF, an Excel export, or a website like a NeetCode or
            Striver list. The planner extracts the rows and AlgoLog checks off everything you already solved on LeetCode
            and Codeforces.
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
                <h3>{group.topic}</h3>
                <span>
                  {group.completed}/{group.items.length}
                </span>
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
  const [tab, setTab] = useState('image');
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
              placeholder="https://neetcode.io/roadmap"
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

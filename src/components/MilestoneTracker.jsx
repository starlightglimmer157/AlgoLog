import React, { useEffect, useState } from 'react';
import { Award, Check, Flame, Pencil, Plus, Target, TrendingUp, X } from 'lucide-react';
import { evaluateMilestone } from '../utils/analytics';

const MILESTONE_TYPES = [
  { id: 'solved', label: 'Problems Solved', icon: Target, presets: [50, 100, 250, 500], unit: 'problems' },
  { id: 'cf_rating', label: 'Codeforces Rating', icon: TrendingUp, presets: [1200, 1400, 1600, 1900], unit: 'rating' },
  { id: 'streak', label: 'Daily Streak', icon: Flame, presets: [7, 14, 30, 60], unit: 'days' },
];

export function MilestoneSidebarCard({ milestone, stats, onOpenConfig }) {
  const progress = evaluateMilestone(milestone, stats);

  if (!progress) {
    return (
      <div className="milestone-card empty">
        <div className="milestone-head">
          <span className="milestone-badge">
            <Target size={13} strokeWidth={1.5} /> Milestone
          </span>
        </div>
        <p className="milestone-empty-copy">Set a solve count, rating, or streak goal to track live progress.</p>
        <button type="button" className="secondary-btn compact-btn milestone-cta-btn" onClick={onOpenConfig}>
          <Plus size={12} strokeWidth={1.5} /> Set milestone
        </button>
      </div>
    );
  }

  return (
    <div className={`milestone-card ${progress.completed ? 'completed' : ''}`}>
      <div className="milestone-head">
        <span className={`milestone-badge ${progress.completed ? 'achieved' : ''}`}>
          {progress.completed ? <Award size={13} strokeWidth={1.5} /> : <Target size={13} strokeWidth={1.5} />}
          {progress.completed ? 'Milestone achieved' : 'Active milestone'}
        </span>
        <button
          type="button"
          className="icon-btn"
          style={{ padding: 3 }}
          title="Edit milestone"
          onClick={onOpenConfig}
        >
          <Pencil size={12} strokeWidth={1.5} />
        </button>
      </div>

      <strong className="milestone-title">{progress.title}</strong>

      <div className="milestone-metrics">
        <span className="mono-num">
          <b>{progress.current}</b> / {progress.target} {progress.unit}
        </span>
        <span className="mono-num milestone-pct">{progress.pct}%</span>
      </div>

      <div className="progress-track">
        <i style={{ width: `${progress.pct}%` }} className={progress.completed ? 'complete' : ''} />
      </div>

      {progress.completed ? (
        <button type="button" className="primary-btn compact-btn milestone-cta-btn" onClick={onOpenConfig}>
          <Plus size={12} strokeWidth={1.5} /> Set next milestone
        </button>
      ) : (
        <p className="milestone-foot">
          {progress.remaining} {progress.unit === 'rating' ? 'pts' : progress.unit} remaining
        </p>
      )}
    </div>
  );
}

export function MilestoneConfigModal({ milestone, stats, onSave, onClear, onClose }) {
  const evaluated = evaluateMilestone(milestone, stats);
  const defaultType = milestone?.type || 'solved';
  const [type, setType] = useState(defaultType);

  const getSuggestedTarget = (t) => {
    if (milestone && milestone.type === t && !evaluated?.completed) return String(milestone.target);
    if (t === 'cf_rating') {
      const base = Number(stats.cfRating) || 800;
      return String(Math.ceil((base + 150) / 100) * 100);
    }
    if (t === 'streak') {
      const base = Number(stats.streak) || 0;
      return String(base >= 14 ? base + 14 : base >= 7 ? 14 : 7);
    }
    const base = Number(stats.solved) || 0;
    if (base < 50) return '50';
    if (base < 100) return '100';
    return String(Math.ceil((base + 25) / 50) * 50);
  };

  const [target, setTarget] = useState(() => getSuggestedTarget(defaultType));
  const [title, setTitle] = useState(milestone?.title || '');

  useEffect(() => {
    setTarget(getSuggestedTarget(type));
    if (!milestone || milestone.type !== type) setTitle('');
  }, [type]);

  const activeMeta = MILESTONE_TYPES.find((m) => m.id === type) || MILESTONE_TYPES[0];

  const handleSubmit = (e) => {
    e.preventDefault();
    const numTarget = Math.max(1, Math.round(Number(target) || 0));
    if (!numTarget) return;
    onSave({
      type,
      target: numTarget,
      title: title.trim(),
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" style={{ maxWidth: 440 }} onSubmit={handleSubmit}>
        <div className="modal-heading">
          <div>
            <div className="detail-platform">GOAL CONFIGURATION</div>
            <h2>{milestone ? 'Update milestone' : 'Set a milestone'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={17} strokeWidth={1.5} />
          </button>
        </div>

        <div className="milestone-type-grid">
          {MILESTONE_TYPES.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                className={`milestone-type-btn ${type === m.id ? 'active' : ''}`}
                onClick={() => setType(m.id)}
              >
                <Icon size={14} strokeWidth={1.5} />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="form-grid" style={{ marginTop: 14 }}>
          <label className="wide">
            Target ({activeMeta.unit}) — Current:{' '}
            {type === 'cf_rating' ? stats.cfRating || 0 : type === 'streak' ? stats.streak : stats.solved}
            <input
              type="number"
              min="1"
              required
              autoFocus
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
        </div>

        <div className="milestone-presets">
          {activeMeta.presets.map((p) => (
            <button
              key={p}
              type="button"
              className={`preset-chip ${Number(target) === p ? 'active' : ''}`}
              onClick={() => setTarget(String(p))}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="form-grid" style={{ marginTop: 12 }}>
          <label className="wide">
            Custom label (optional)
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'cf_rating'
                  ? `e.g. Hit Pupil (${target})`
                  : type === 'streak'
                  ? `e.g. ${target}-day consistency run`
                  : `e.g. Reach ${target} problems`
              }
            />
          </label>
        </div>

        <div className="modal-actions">
          {milestone ? (
            <button type="button" className="delete-btn" onClick={onClear}>
              Clear goal
            </button>
          ) : (
            <span />
          )}
          <div className="action-right">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn">
              <Check size={14} strokeWidth={1.5} /> Save Milestone
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

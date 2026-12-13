import { getTee } from '../data/course';
import type { TeeId } from '../domain/types';

export function TeeBadge({ teeId, showName = true }: { teeId: TeeId; showName?: boolean }) {
  const tee = getTee(teeId);
  return (
    <span className="tee-badge">
      <span className="tee-dot" style={{ background: tee.color }} aria-hidden />
      {showName && tee.name}
    </span>
  );
}

interface StepperProps {
  label: string;
  hint?: string;
  value: number | null;
  min?: number;
  max?: number;
  /** Value to start from when the current value is null. */
  startAt?: number;
  onChange: (value: number) => void;
  large?: boolean;
}

export function Stepper({ label, hint, value, min = 0, max = 20, startAt = 0, onChange, large }: StepperProps) {
  const current = value ?? startAt;
  const dec = () => onChange(value === null ? startAt : Math.max(min, current - 1));
  const inc = () => onChange(value === null ? startAt : Math.min(max, current + 1));
  return (
    <div className={`stepper${large ? ' stepper--large' : ''}`}>
      <div className="stepper-label">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="stepper-controls">
        <button type="button" onClick={dec} aria-label={`Decrease ${label}`} disabled={value !== null && current <= min}>
          −
        </button>
        <output aria-live="polite" aria-label={label}>
          {value ?? '–'}
        </output>
        <button type="button" onClick={inc} aria-label={`Increase ${label}`} disabled={value !== null && current >= max}>
          +
        </button>
      </div>
    </div>
  );
}

export function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="stat-tile">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function PracticeToggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span>
        <strong>Practice round</strong>
        <small>Stats are kept, but it never counts toward your handicap.</small>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

interface CounterProps {
  /** Short label shown on screen. */
  label: string;
  /** Full name used for screen readers. */
  name: string;
  value: number;
  max?: number;
  onChange: (value: number) => void;
}

/** Compact counter for secondary stats, laid out three to a row on phones. */
export function Counter({ label, name, value, max = 10, onChange }: CounterProps) {
  return (
    <div className="counter">
      <span className="counter-label">{label}</span>
      <output aria-label={name}>{value}</output>
      <div className="counter-buttons">
        <button type="button" aria-label={`Decrease ${name}`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 1))}>
          −
        </button>
        <button type="button" aria-label={`Increase ${name}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          +
        </button>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Plus, RotateCcw, ChevronDown } from 'lucide-react';
import type { RxLineInput } from '../lib/prescriptions';

export interface PreviousRx {
  dx: string | null;
  advice: string[];
  clinicalNote?: string | null;
  lines: RxLineInput[];
  issuedAt?: string | null;
}

export interface PreviousRxCardProps {
  rx: PreviousRx;
  /** Names already on the current prescription, so repeats aren't offered twice. */
  existingNames: string[];
  /** Add every line not already present, plus the diagnosis and advice. */
  onRepeatAll: (rx: PreviousRx) => void;
  /** Add a single medicine. */
  onAddLine: (line: RxLineInput) => void;
  disabled?: boolean;
}

function fmtDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function daysAgo(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso).getTime();
  if (Number.isNaN(d)) return null;
  const days = Math.floor((Date.now() - d) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  return months === 1 ? '1 month ago' : `${months} months ago`;
}

/**
 * The patient's last prescription from this doctor, offered as a one-tap repeat.
 *
 * Why this exists: measured outpatient consultation time in Bangladesh runs
 * between 48 seconds and about four minutes. Composing a prescription from an
 * empty form cannot beat a paper pad in that window, so the digital path is
 * abandoned. Starting from the last prescription turns the common follow-up
 * visit into "change one line and issue".
 *
 * Why it is NOT applied automatically: a prescription the doctor did not
 * consciously choose could be issued unchanged. Every path here needs a
 * deliberate tap, and the card always states what it is and how old it is.
 */
export function PreviousRxCard({ rx, existingNames, onRepeatAll, onAddLine, disabled }: PreviousRxCardProps) {
  const [open, setOpen] = useState(false);
  const present = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const remaining = rx.lines.filter((l) => !present.has(l.name.trim().toLowerCase()));
  const when = fmtDate(rx.issuedAt);
  const ago = daysAgo(rx.issuedAt);

  if (rx.lines.length === 0) return null;

  return (
    <section className="prev-rx" aria-label="Previous prescription">
      <div className="prev-rx-head">
        <div className="prev-rx-titles">
          <h4>
            Last prescription
            {when && <span className="prev-rx-when"> · {when}</span>}
            {ago && <span className="prev-rx-ago"> ({ago})</span>}
          </h4>
          <p>
            {rx.dx ? <span className="prev-rx-dx">{rx.dx}</span> : null}
            {rx.dx ? ' · ' : ''}
            {rx.lines.length} medicine{rx.lines.length === 1 ? '' : 's'}
            {remaining.length === 0 ? ' · all already added' : ''}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-soft btn-sm"
          onClick={() => onRepeatAll(rx)}
          disabled={disabled || remaining.length === 0}
        >
          <RotateCcw size={15} aria-hidden />
          Repeat all
        </button>
        <button
          type="button"
          className={`btn btn-ghost btn-sm prev-rx-toggle${open ? ' open' : ''}`}
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="prev-rx-list"
        >
          <ChevronDown size={15} aria-hidden />
          <span className="cc-sr-only">{open ? 'Hide' : 'Show'} previous medicines</span>
        </button>
      </div>

      {open && (
        <ul className="prev-rx-list" id="prev-rx-list">
          {rx.lines.map((l, i) => {
            const already = present.has(l.name.trim().toLowerCase());
            return (
              <li key={`${l.name}-${i}`}>
                <div className="grow">
                  <div className="prev-rx-name">{l.name}</div>
                  <div className="prev-rx-meta">
                    {[l.generic, l.dose, l.timing, l.duration].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onAddLine(l)}
                  disabled={disabled || already}
                >
                  <Plus size={14} aria-hidden />
                  {already ? 'Added' : 'Add'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

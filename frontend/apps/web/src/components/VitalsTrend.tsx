import { useId, useState } from 'react';

export interface VitalReadingPoint {
  at: string;
  pulse?: number;
  glucose?: number;
  weight?: number;
  temp?: number;
}

interface Measure {
  key: 'pulse' | 'glucose' | 'weight' | 'temp';
  label: string;
  unit: string;
  /** Normal adult range. Values outside it get the warning treatment. */
  normal?: [number, number];
  decimals?: number;
}

/**
 * Reference ranges are the common adult outpatient values used in Bangladeshi
 * chamber practice. They flag a reading for the doctor's attention; they are not
 * a diagnosis, and the doctor's own judgement governs.
 */
const MEASURES: Measure[] = [
  { key: 'pulse', label: 'Pulse', unit: 'bpm', normal: [60, 100] },
  { key: 'glucose', label: 'Glucose', unit: 'mmol/L', normal: [4, 7.8], decimals: 1 },
  { key: 'weight', label: 'Weight', unit: 'kg', decimals: 1 },
  { key: 'temp', label: 'Temp', unit: '°C', normal: [36.1, 37.5], decimals: 1 },
];

const W = 240;
const H = 44;
const PAD = 4;

function fmt(v: number, decimals = 0) {
  return v.toFixed(decimals);
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function Sparkline({
  points,
  measure,
  labelledBy,
}: {
  points: Array<{ at: string; value: number }>;
  measure: Measure;
  labelledBy: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const clipId = useId();

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  // A flat series would divide by zero; give it a band so the line sits centred.
  const span = max - min || Math.max(1, max * 0.1);
  const lo = min - span * 0.15;
  const hi = max + span * 0.15;

  const x = (i: number) => (points.length === 1 ? W / 2 : PAD + (i * (W - PAD * 2)) / (points.length - 1));
  const y = (v: number) => H - PAD - ((v - lo) / (hi - lo)) * (H - PAD * 2);

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L ${x(points.length - 1).toFixed(1)} ${H} L ${x(0).toFixed(1)} ${H} Z`;
  const lastIdx = points.length - 1;

  return (
    <div className="vt-spark">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-labelledby={labelledBy}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width={W} height={H} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <path d={area} className="vt-area" />
          <path d={line} className="vt-line" fill="none" />
        </g>
        {/* Emphasised endpoint — the reading that matters is the latest one. */}
        <circle cx={x(lastIdx)} cy={y(points[lastIdx].value)} r="3.5" className="vt-end" />
        {/* Invisible, generous hit targets: one column per reading. */}
        {points.map((p, i) => (
          <rect
            key={p.at}
            x={x(i) - (W / points.length) / 2}
            y={0}
            width={W / points.length}
            height={H}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}
        {hover !== null && (
          <circle cx={x(hover)} cy={y(points[hover].value)} r="3.5" className="vt-hover" />
        )}
      </svg>
      <div className="vt-tip" role="status">
        {hover !== null
          ? `${shortDate(points[hover].at)} · ${fmt(points[hover].value, measure.decimals)} ${measure.unit}`
          : `${shortDate(points[0].at)} – ${shortDate(points[lastIdx].at)}`}
      </div>
    </div>
  );
}

/**
 * Vitals over time, one row per measure.
 *
 * Built for a consultation that lasts a minute or two: the current reading is the
 * hero number, the change since the previous visit is a chip, and the sparkline
 * carries the shape. Reading the exact history is a secondary job, served by the
 * table below rather than by labelling every point.
 *
 * Each measure is its own panel — never two scales on one axis.
 */
export function VitalsTrend({ history }: { history: VitalReadingPoint[] }) {
  const baseId = useId();
  // The API returns newest-first; charts read left-to-right in time.
  const rows = [...history].reverse().slice(-12);

  const panels = MEASURES.map((m) => {
    const points = rows
      .map((r) => ({ at: r.at, value: r[m.key] }))
      .filter((p): p is { at: string; value: number } => typeof p.value === 'number');
    return { measure: m, points };
  }).filter((p) => p.points.length > 0);

  if (panels.length === 0) {
    return <p className="qrow-empty">No numeric vitals recorded yet.</p>;
  }

  return (
    <div className="vt">
      {panels.map(({ measure, points }) => {
        const latest = points[points.length - 1];
        const prev = points.length > 1 ? points[points.length - 2] : null;
        const delta = prev ? latest.value - prev.value : null;
        const outOfRange =
          measure.normal && (latest.value < measure.normal[0] || latest.value > measure.normal[1]);
        const labelId = `${baseId}-${measure.key}`;
        const values = points.map((p) => p.value);

        return (
          <div className="vt-row" key={measure.key}>
            <div className="vt-head">
              <span className="vt-label">{measure.label}</span>
              <span className={`vt-value${outOfRange ? ' out' : ''}`}>
                {fmt(latest.value, measure.decimals)}
                <small> {measure.unit}</small>
              </span>
              {delta !== null && delta !== 0 && (
                <span className={`vt-delta ${delta > 0 ? 'up' : 'down'}`}>
                  {delta > 0 ? '▲' : '▼'} {fmt(Math.abs(delta), measure.decimals)}
                </span>
              )}
              {outOfRange && measure.normal && (
                <span className="vt-flag">
                  outside {measure.normal[0]}–{measure.normal[1]}
                </span>
              )}
            </div>

            {/* The chart's accessible description — also the sparkline's aria-labelledby. */}
            <span id={labelId} className="cc-sr-only">
              {measure.label} over {points.length} readings from {shortDate(points[0].at)} to{' '}
              {shortDate(latest.at)}. Latest {fmt(latest.value, measure.decimals)} {measure.unit}. Lowest{' '}
              {fmt(Math.min(...values), measure.decimals)}, highest {fmt(Math.max(...values), measure.decimals)}.
            </span>

            <Sparkline points={points} measure={measure} labelledBy={labelId} />

            <div className="vt-range">
              <span>{fmt(Math.min(...values), measure.decimals)}</span>
              <span className="vt-range-sep">–</span>
              <span>{fmt(Math.max(...values), measure.decimals)}</span>
            </div>
          </div>
        );
      })}

      {/* Table view: the same numbers, for screen readers, print, and anyone who
          needs the exact history rather than the shape. */}
      <details className="vt-table">
        <summary>Show all readings as a table</summary>
        <div className="cc-table-wrap">
          <table className="cc-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                {panels.map(({ measure }) => (
                  <th scope="col" className="num" key={measure.key}>
                    {measure.label} ({measure.unit})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.at}>
                  <td>{new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  {panels.map(({ measure }) => {
                    const v = r[measure.key];
                    return (
                      <td className="num" key={measure.key}>
                        {typeof v === 'number' ? fmt(v, measure.decimals) : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

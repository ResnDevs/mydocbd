import { DOSE_PATTERNS, TIMING_OPTIONS } from '../lib/prescription-options';

interface Props {
  dose: string;
  timing: string;
  duration: string;
  disabled?: boolean;
  onDoseChange: (v: string) => void;
  onTimingChange: (v: string) => void;
  onDurationChange: (v: string) => void;
}

export function PrescriptionMedFields({
  dose,
  timing,
  duration,
  disabled,
  onDoseChange,
  onTimingChange,
  onDurationChange,
}: Props) {
  return (
    <div className="dose-row">
      <select
        className="input rx-select"
        value={dose}
        disabled={disabled}
        onChange={(e) => onDoseChange(e.target.value)}
        aria-label="Dose pattern (morning+noon+evening)"
      >
        {!DOSE_PATTERNS.includes(dose) && dose && (
          <option value={dose}>{dose}</option>
        )}
        {DOSE_PATTERNS.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      <select
        className="input rx-select"
        value={timing}
        disabled={disabled}
        onChange={(e) => onTimingChange(e.target.value)}
        aria-label="Timing"
      >
        {!TIMING_OPTIONS.includes(timing as (typeof TIMING_OPTIONS)[number]) && timing && (
          <option value={timing}>{timing}</option>
        )}
        {TIMING_OPTIONS.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <input
        className="input"
        value={duration}
        disabled={disabled}
        onChange={(e) => onDurationChange(e.target.value)}
        style={{ width: 100 }}
        aria-label="Duration"
        placeholder="30 days"
      />
    </div>
  );
}

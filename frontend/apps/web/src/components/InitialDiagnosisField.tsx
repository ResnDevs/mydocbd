import { INITIAL_DIAGNOSIS_OPTIONS } from '@connected-care/types';

type Props = {
  value: string;
  onChange: (value: string) => void;
  otherValue?: string;
  onOtherChange?: (value: string) => void;
  label?: string;
  required?: boolean;
};

export function InitialDiagnosisField({
  value,
  onChange,
  otherValue = '',
  onOtherChange,
  label = 'Initial diagnosis',
  required,
}: Props) {
  const isOther = value === 'Other';

  return (
    <div className="auth-field">
      <label>
        {label}
        {required && ' *'}
      </label>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)} required={required}>
        <option value="">Select complaint…</option>
        {INITIAL_DIAGNOSIS_OPTIONS.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      {isOther && onOtherChange && (
        <input
          className="input"
          style={{ marginTop: 8 }}
          placeholder="Describe symptoms…"
          value={otherValue}
          onChange={(e) => onOtherChange(e.target.value)}
        />
      )}
    </div>
  );
}

export function resolveInitialDiagnosis(selected: string, otherText: string) {
  if (!selected) return undefined;
  if (selected === 'Other') return otherText.trim() || undefined;
  return selected;
}

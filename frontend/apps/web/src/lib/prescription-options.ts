/** Morning + Noon + Evening dose patterns (M+N+E). */

/** Most common patterns first, then all non-zero 0|1|2 combinations. */
export const COMMON_DOSE_PATTERNS = [
  '1+0+0',
  '0+1+0',
  '0+0+1',
  '1+1+0',
  '1+0+1',
  '0+1+1',
  '1+1+1',
  '2+0+0',
  '0+2+0',
  '0+0+2',
  '1/2+0+0',
  '2+1+0',
  '1+1+2',
] as const;

function allMnePatterns(): string[] {
  const vals = [0, 1, 2] as const;
  const fmt = (v: number) => (v === 0 ? '0' : String(v));
  const out: string[] = [];
  for (const m of vals) {
    for (const n of vals) {
      for (const e of vals) {
        if (m === 0 && n === 0 && e === 0) continue;
        out.push(`${fmt(m)}+${fmt(n)}+${fmt(e)}`);
      }
    }
  }
  return out;
}

export const DOSE_PATTERNS: string[] = [
  ...COMMON_DOSE_PATTERNS,
  ...allMnePatterns().filter((p) => !(COMMON_DOSE_PATTERNS as readonly string[]).includes(p)),
];

export const TIMING_OPTIONS = [
  'After meal',
  'Before meal',
  'With meal',
  'Empty stomach',
  'At bedtime',
  'As needed',
] as const;

export const DEFAULT_DOSE = '1+0+0';
export const DEFAULT_TIMING = 'After meal';
export const DEFAULT_DURATION = '30 days';

/** Quick-add advice lines on the prescription builder. */
export const COMMON_ADVICE = [
  'Low-salt diet (<5g/day)',
  'Brisk walk 30 min/day',
  'Home BP monitoring twice daily',
  'Sugar-free diet',
  'Plenty of fluids',
  'Avoid smoking and alcohol',
] as const;

/** Quick-add chief complaints (C/C); the doctor adds how long, e.g. "Fever for 3 days". */
export const COMMON_COMPLAINTS = [
  'Fever',
  'Cough',
  'Headache',
  'Sore throat',
  'Abdominal pain',
  'Loose motion',
  'Vomiting',
  'Chest pain',
  'Shortness of breath',
  'Body ache',
  'Weakness',
  'Burning micturition',
] as const;

/** Quick-add investigations (Ix), named as chambers here write them. */
export const COMMON_INVESTIGATIONS = [
  'CBC',
  'RBS',
  'FBS',
  'HbA1c',
  'Serum creatinine',
  'Lipid profile',
  'SGPT (ALT)',
  'Urine R/E',
  'TSH',
  'Chest X-ray P/A view',
  'ECG',
  'USG of whole abdomen',
] as const;

/** Follow-up intervals offered as one tap, in days. */
export const FOLLOW_UP_DAYS = [3, 7, 14, 30, 90] as const;

export type TimingOption = (typeof TIMING_OPTIONS)[number];

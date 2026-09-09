/**
 * Reference-range selection and abnormal flagging for lab results.
 *
 * Kept free of database and network imports so it can be tested directly: these
 * functions decide what a clinician sees flagged, and a wrong range is a wrong
 * clinical signal. Sex matters — haemoglobin normal for a woman is anaemic for
 * a man — so a range that names a sex must beat one that does not.
 */

export interface RangeRow {
  sex?: string | null;
  ageMin?: number | null;
  ageMax?: number | null;
  low?: number | null;
  high?: number | null;
  text?: string | null;
}

export interface PatientCtx {
  sex?: string | null;
  age?: number | null;
}

/**
 * Pick the range that best fits this patient.
 *
 * More specific wins: a row naming the patient's sex beats a sex-agnostic row,
 * and a row bounding age beats one that does not. A row naming the WRONG sex is
 * never eligible, however well it matches on age.
 */
export function pickRange(rows: RangeRow[], patient: PatientCtx): RangeRow | null {
  const eligible = rows.filter((r) => {
    if (r.sex && patient.sex && r.sex.toUpperCase() !== patient.sex.toUpperCase()) return false;
    // A sex-specific range cannot be applied to a patient of unknown sex —
    // guessing would be worse than falling back to a general range.
    if (r.sex && !patient.sex) return false;
    if (typeof patient.age === 'number') {
      if (typeof r.ageMin === 'number' && patient.age < r.ageMin) return false;
      if (typeof r.ageMax === 'number' && patient.age > r.ageMax) return false;
    } else if (typeof r.ageMin === 'number' || typeof r.ageMax === 'number') {
      return false;
    }
    return true;
  });
  if (eligible.length === 0) return null;

  const score = (r: RangeRow) =>
    (r.sex ? 2 : 0) + (typeof r.ageMin === 'number' || typeof r.ageMax === 'number' ? 1 : 0);
  return [...eligible].sort((a, b) => score(b) - score(a))[0];
}

/** A result is numeric only when the entire string is a number. "<0.01" is not. */
export function parseNumeric(value: string): number | undefined {
  const t = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isNaN(n) ? undefined : n;
}

/**
 * Flag against the selected range. Arithmetic on stated bounds, not judgement;
 * a value exactly on a boundary is in range.
 */
export function flagAbnormal(
  numeric: number | undefined,
  low: number | null | undefined,
  high: number | null | undefined,
): 'low' | 'high' | null {
  if (numeric === undefined) return null;
  if (typeof low === 'number' && numeric < low) return 'low';
  if (typeof high === 'number' && numeric > high) return 'high';
  return null;
}

/** Human-readable range for the printed report, e.g. "13.0 - 17.0". */
export function formatRange(r: RangeRow | null): string | null {
  if (!r) return null;
  if (r.text) return r.text;
  if (typeof r.low === 'number' && typeof r.high === 'number') return `${r.low} - ${r.high}`;
  if (typeof r.low === 'number') return `> ${r.low}`;
  if (typeof r.high === 'number') return `< ${r.high}`;
  return null;
}

/**
 * Accession numbers are printed on tubes and read back under time pressure, so
 * they avoid characters that misread: no O/0, I/1, or lowercase.
 */
const ACCESSION_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function formatAccession(seq: number, date = new Date()): string {
  const y = String(date.getFullYear()).slice(-2);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  let n = seq;
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix = ACCESSION_ALPHABET[n % ACCESSION_ALPHABET.length] + suffix;
    n = Math.floor(n / ACCESSION_ALPHABET.length);
  }
  return `${y}${m}${d}-${suffix}`;
}

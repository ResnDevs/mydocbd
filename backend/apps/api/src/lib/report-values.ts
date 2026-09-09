/**
 * Pure helpers for turning a printed lab line into structured data.
 *
 * Deliberately free of database and model imports: these decide what a doctor
 * sees flagged in red, so they must be testable on their own.
 */

/** Split a printed reference range into bounds. Anything non-numeric stays text. */
export function parseRefRange(refText?: string | null): { refLow?: number; refHigh?: number } {
  if (!refText) return {};
  const m = refText.replace(/,/g, '').match(/(-?\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(-?\d+(?:\.\d+)?)/i);
  if (!m) return {};
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  if (Number.isNaN(lo) || Number.isNaN(hi)) return {};
  return { refLow: lo, refHigh: hi };
}

/**
 * A result is numeric only when the whole string is a number. "<0.01", "Trace"
 * and "11.2 g/dL" are all real lab values and none of them may become a point
 * on a chart, so they return undefined rather than a partial parse.
 */
export function parseNumeric(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return undefined;
  const n = Number(trimmed);
  return Number.isNaN(n) ? undefined : n;
}

/**
 * Flag against the range the lab itself printed. This is arithmetic on stated
 * bounds, not a clinical judgement — a value on the boundary is in range.
 */
export function flagAbnormal(
  numeric: number | undefined,
  refLow: number | undefined,
  refHigh: number | undefined,
): 'low' | 'high' | null {
  if (numeric === undefined) return null;
  if (refLow !== undefined && numeric < refLow) return 'low';
  if (refHigh !== undefined && numeric > refHigh) return 'high';
  return null;
}

/**
 * Lab results out of a printed report's text, as OCR or a PDF's text layer
 * gives it: one row per line that reads as "test, result, unit, range".
 *
 * Conservative by design. Every row it returns still lands unconfirmed and
 * goes through a person ticking it against the original (see
 * services/report-extraction.ts), but a line it cannot read with confidence
 * is skipped rather than guessed: a missing row is noticed at review, a
 * plausible wrong one may not be.
 *
 * Handles the shapes Bangladeshi reports print: result before or after the
 * range, units after either, lakh-grouped counts ("1,50,000"), H/L flags,
 * ranges as "13.0 - 17.0", "(4.0-11.0)", "< 200" or "Up to 40", and
 * qualitative results ("Negative", "Nil", "Trace").
 */

export interface TextRow {
  analyte: string;
  value: string;
  unit?: string;
  refText?: string;
}

const QUALITATIVE = 'Negative|Positive|Nil|Trace|Absent|Present|Non[- ]?reactive|Reactive|Normal|Not detected|Detected';
const NUM = String.raw`\d+(?:\.\d+)?`;
const VALUE = new RegExp(String.raw`(?<![\w./])([<>]=?\s?${NUM}|${NUM}|${QUALITATIVE})(?![\w/]|\.\d)`, 'i');
const RANGE = new RegExp(String.raw`\(?\s*(${NUM}\s*(?:-|to)\s*${NUM}|[<>]=?\s*${NUM}|up\s*to\s*${NUM})\s*\)?`, 'i');
// Units as reports print them: g/dL, mg/dL, mmol/L, U/L, IU/L, %, fL, pg, x10^9/L, /cumm, lac/cumm, mEq/L, µIU/mL.
const UNIT = /^(%|[a-zµμ]{1,6}(?:\/[a-zµμ0-9.]{1,8})?|(?:x\s?)?10\^?\d{1,2}\s?\/[a-zµμ]{1,5}|\/[a-zµμ]{1,5}|[a-zµμ]{1,5}\/[a-zµμ]{1,5}\/?[a-zµμ]{0,4})$/i;
const FLAG = /^(H|L|High|Low|\*+)$/i;

/** Lines that are part of the form, not results: names, dates, headings, page furniture. */
const FURNITURE = /^(test|tests|investigation|investigations|parameter|result|results|unit|units|reference|ref|range|normal|biological|patient|name|age|sex|gender|date|time|specimen|sample|collected|received|reported|report|doctor|dr|consultant|referred|ref\.? by|page|lab|id|no|bill|invoice|mobile|phone|address|method|remarks?|comment|note|signature|technologist|pathologist)\b/i;

/** Words a sentence has and a test name does not. */
const PROSE = /\b(please|kindly|your|you|dear|thank|collect|counter|visit|call|contact|our|we)\b/i;

function normalise(line: string): string {
  return line
    .replace(/[|¦_]+/g, ' ')
    .replace(/[–—−]/g, '-')
    // "1,50,000" and "150,000" are one number; a decimal comma is not used on these reports.
    .replace(/\b(\d{1,3}(?:,\d{2,3})+)\b/g, (m) => m.replace(/,/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanAnalyte(raw: string): string | null {
  const a = raw.replace(/[:.\-\s]+$/, '').replace(/^[^A-Za-z(]+/, '').trim();
  if (a.length < 2 || a.length > 60) return null;
  if ((a.match(/[A-Za-z]/g) ?? []).length < 2) return null;
  if (FURNITURE.test(a)) return null;
  const words = a.split(' ');
  // OCR's commonest misreading of a result: a digit taken for a letter, "1.4" as
  // "I 4". A name ending in a stray single letter, or holding a unit, means the
  // result was misread; the line is left for the reviewer, not guessed at.
  if (words.length > 1 && /^[A-Za-z|]$/.test(words[words.length - 1])) return null;
  if (words.some((w) => w.includes('/') && UNIT.test(w))) return null;
  // A test is named in a few words; a sentence with a number in it is not a result.
  if (words.length > 6 || PROSE.test(a)) return null;
  return a;
}

export function parseReportText(text: string): TextRow[] {
  const rows: TextRow[] = [];
  const seen = new Set<string>();
  for (const original of text.split(/\r?\n/)) {
    const line = normalise(original);
    if (line.length < 4) continue;
    const m = VALUE.exec(line);
    if (!m || m.index === 0) continue;
    const analyte = cleanAnalyte(line.slice(0, m.index));
    if (!analyte) continue;
    // A number that is the start of a range ("13.0 - 17.0") is not the result.
    let value = m[1].replace(/\s+/g, '');
    let rest = line.slice(m.index + m[0].length).trim();
    if (/^(-|to)\s*\d/i.test(rest)) continue;

    let refText: string | undefined;
    const r = RANGE.exec(rest);
    if (r) {
      refText = r[1].replace(/\s+/g, ' ').trim();
      rest = (rest.slice(0, r.index) + ' ' + rest.slice(r.index + r[0].length)).trim();
    }
    let unit: string | undefined;
    const toks = rest.split(' ').filter(Boolean);
    const used = new Set<number>();
    toks.forEach((tok, i) => {
      if (FLAG.test(tok) || unit || !UNIT.test(tok)) return;
      unit = tok;
      used.add(i);
      // "mm/1st hr": the ESR's unit is two words.
      if (/^(hr|hour|h)$/i.test(toks[i + 1] ?? '')) {
        unit += ` ${toks[i + 1]}`;
        used.add(i + 1);
      }
    });
    // Lines whose leftover words are not a unit or a flag are prose or a heading with a number in it.
    const leftover = toks.filter((t, i) => !used.has(i) && !FLAG.test(t));
    if (leftover.length > 2) continue;
    if (/^\d/.test(value) && value.length > 9) continue;
    value = value.replace(/^(<|>)=?/, (s) => s);
    const key = analyte.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ analyte, value, ...(unit && { unit }), ...(refText && { refText }) });
  }
  return rows.slice(0, 80);
}

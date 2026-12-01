import { describe, expect, it } from 'vitest';
import { parseReportText } from '../../apps/api/src/lib/report-text.js';

/**
 * Results out of a printed report's text, as OCR gives it: column order,
 * separators and spacing vary by laboratory; page furniture must not become
 * a "result".
 */

const CBC = `POPULAR DIAGNOSTIC CENTRE LTD.
Patient Name : Rahima Begum        Age : 34 Years      Sex : Female
Ref. By : Dr. A. Karim             Date : 12/11/2026
Specimen : Blood (EDTA)
COMPLETE BLOOD COUNT (CBC)
Test                     Result      Unit          Reference Range
Haemoglobin (Hb)         10.9   L    g/dL          12.0 - 15.5
Total WBC Count          11,800 H    /cumm         4,000 - 11,000
Platelet Count           1,50,000    /cumm         1,50,000 - 4,50,000
ESR (Westergren)         38          mm/1st hr     0 - 20
Neutrophils              72          %             40 - 75
MCV                      78.5        fL            80 - 100
Page 1 of 2`;

const BIOCHEM = `| Parameter | Result | Ref. Range | Unit |
| Serum Creatinine | 1.4 * | 0.6 - 1.2 | mg/dL |
| Random Blood Sugar (RBS) | 11.2 | < 7.8 | mmol/L |
| SGPT (ALT) | 52 | Up to 40 | U/L |
| HbA1c | 7.9 | 4.0-5.6 | % |
Reported by: Lab Technologist`;

const URINE = `URINE R/E
Sugar : Nil
Albumin : Trace
Pus cells : 2-4 /HPF
Epithelial cells : Few`;

describe('results from report text', () => {
  it('reads a CBC: flags, lakh-grouped counts, units and ranges', () => {
    expect(parseReportText(CBC)).toEqual([
      { analyte: 'Haemoglobin (Hb)', value: '10.9', unit: 'g/dL', refText: '12.0 - 15.5' },
      { analyte: 'Total WBC Count', value: '11800', unit: '/cumm', refText: '4000 - 11000' },
      { analyte: 'Platelet Count', value: '150000', unit: '/cumm', refText: '150000 - 450000' },
      { analyte: 'ESR (Westergren)', value: '38', unit: 'mm/1st hr', refText: '0 - 20' },
      { analyte: 'Neutrophils', value: '72', unit: '%', refText: '40 - 75' },
      { analyte: 'MCV', value: '78.5', unit: 'fL', refText: '80 - 100' },
    ]);
  });

  it('reads a table with the range before the unit, starred flags and one-sided ranges', () => {
    expect(parseReportText(BIOCHEM)).toEqual([
      { analyte: 'Serum Creatinine', value: '1.4', unit: 'mg/dL', refText: '0.6 - 1.2' },
      { analyte: 'Random Blood Sugar (RBS)', value: '11.2', unit: 'mmol/L', refText: '< 7.8' },
      { analyte: 'SGPT (ALT)', value: '52', unit: 'U/L', refText: 'Up to 40' },
      { analyte: 'HbA1c', value: '7.9', unit: '%', refText: '4.0-5.6' },
    ]);
  });

  it('reads results written in words, and skips what it cannot read with confidence', () => {
    // "2-4 /HPF" is a range-shaped count and "Few" is no result it knows: both left for the reviewer.
    expect(parseReportText(URINE)).toEqual([
      { analyte: 'Sugar', value: 'Nil' },
      { analyte: 'Albumin', value: 'Trace' },
    ]);
  });

  it('never turns names, dates, ages or page numbers into results', () => {
    const rows = parseReportText(CBC + '\n' + BIOCHEM);
    for (const r of rows) expect(r.analyte).not.toMatch(/patient|age|date|page|ref|reported|specimen/i);
    expect(parseReportText('Age : 45 Years\nDate : 12/11/2026\nPage 2 of 3\nBill No 10234')).toEqual([]);
  });

  it('leaves a result OCR misread as a letter for the reviewer, rather than reporting the wrong number', () => {
    // "1.4" read as "I 4": reporting Creatinine 4 would be a plausible, wrong, high value.
    expect(parseReportText('Serum Creatinine I 4 mg/dL 0.6 - 1.2\nHaemoglobin l 2.5 g/dL 12-15')).toEqual([]);
    expect(parseReportText('Serum Creatinine en mg/dL 0.6 - 1.2')).toEqual([]);
  });

  it('does not take a sentence with a number in it for a result', () => {
    expect(parseReportText('Please collect your report from counter 3.\nKindly bring this slip on 15th.')).toEqual([]);
  });

  it('reports each test once', () => {
    expect(parseReportText('Haemoglobin 11.2 g/dL 13-17\nHaemoglobin 11.2 g/dL 13-17')).toHaveLength(1);
  });
});

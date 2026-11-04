import { describe, expect, it } from 'vitest';
import { annualTax, DEFAULT_TAX_RULES, taxYearMonths } from '../../apps/api/src/lib/tax.js';

describe('salary income tax (Finance Act 2024 defaults)', () => {
  it('pays nothing while taxable income stays under the threshold', () => {
    // 450,000 less a third exempt is 300,000: under 350,000.
    expect(annualTax(450_000, 'general', 0)).toMatchObject({ exemptBdt: 150_000, taxableBdt: 300_000, taxBdt: 0, minimumApplied: false });
  });

  it('taxes the bands above the threshold', () => {
    // 900,000: 300,000 exempt, 600,000 taxable, 250,000 over: 100,000 at 5% and 150,000 at 10%.
    const w = annualTax(900_000, 'general', 0);
    expect(w.bands).toEqual([
      { amountBdt: 100_000, ratePercent: 5, taxBdt: 5_000 },
      { amountBdt: 150_000, ratePercent: 10, taxBdt: 15_000 },
    ]);
    expect(w.taxBdt).toBe(20_000);
  });

  it('caps the exemption', () => {
    // A third of 1,800,000 is 600,000; the cap is 450,000. 1,350,000 taxable, 1,000,000 over.
    expect(annualTax(1_800_000, 'general', 0)).toMatchObject({ exemptBdt: 450_000, taxableBdt: 1_350_000, taxBdt: 5_000 + 40_000 + 75_000 });
  });

  it('raises the threshold by category', () => {
    expect(annualTax(900_000, 'female_or_senior', 0).taxBdt).toBe(5_000 + 10_000);
    expect(annualTax(900_000, 'disabled', 0).taxBdt).toBe(5_000 + 2_500);
    expect(annualTax(900_000, 'freedom_fighter', 0).taxBdt).toBe(5_000);
  });

  it('takes the rebate off, never below nothing, and then the minimum', () => {
    expect(annualTax(1_800_000, 'general', 20_000).taxBdt).toBe(100_000);
    // 540,000: 360,000 taxable, 10,000 over at 5% is 500; the minimum is 5,000.
    expect(annualTax(540_000, 'general', 0)).toMatchObject({ grossTaxBdt: 500, minimumApplied: true, taxBdt: 5_000 });
    expect(annualTax(540_000, 'general', 1_000_000)).toMatchObject({ rebateBdt: 500, taxBdt: 5_000 });
  });

  it('runs the open top band to the end', () => {
    const w = annualTax(10_000_000, 'general', 0);
    expect(w.bands.at(-1)).toMatchObject({ ratePercent: 30 });
    expect(w.bands.reduce((s, b) => s + b.amountBdt, 0)).toBe(w.taxableBdt - 350_000);
  });

  it('follows rules a clinic sets', () => {
    const rules = { ...DEFAULT_TAX_RULES, exemptDivisor: 0, minimumTaxBdt: 0, bands: [{ widthBdt: null, ratePercent: 10 }] };
    expect(annualTax(450_000, 'general', 0, rules)).toMatchObject({ exemptBdt: 0, taxBdt: 10_000 });
  });

  it('names the months of a tax year from July', () => {
    expect(taxYearMonths(2026)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']);
  });
});

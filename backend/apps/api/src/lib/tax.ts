/**
 * Income tax on salary for a tax year (July to June), worked the way the
 * Income Tax Act 2023 lays it out: part of salary is exempt, the first slice
 * of what remains is tax free at a threshold that depends on who the employee
 * is, the rest is taxed in bands, a rebate comes off, and anyone whose income
 * is over the threshold pays at least the minimum.
 *
 * The defaults are the Finance Act 2024 rates. They change with each budget,
 * so a clinic can set its own (TaxPolicy) and should have an accountant check
 * them. This computes a suggestion for monthly withholding, not a return.
 */

export const TAX_CATEGORIES = ['general', 'female_or_senior', 'disabled', 'freedom_fighter'] as const;
export type TaxCategory = (typeof TAX_CATEGORIES)[number];
export type TaxBand = { widthBdt: number | null; ratePercent: number };
export type TaxRules = {
  /** One part in this many of salary is exempt (3 = a third); 0 for none. */
  exemptDivisor: number;
  exemptCapBdt: number;
  thresholds: Record<TaxCategory, number>;
  /** Bands above the threshold, in order; only the last may be open-ended. */
  bands: TaxBand[];
  minimumTaxBdt: number;
};

export const DEFAULT_TAX_RULES: TaxRules = {
  exemptDivisor: 3,
  exemptCapBdt: 450_000,
  thresholds: { general: 350_000, female_or_senior: 400_000, disabled: 475_000, freedom_fighter: 500_000 },
  bands: [
    { widthBdt: 100_000, ratePercent: 5 },
    { widthBdt: 400_000, ratePercent: 10 },
    { widthBdt: 500_000, ratePercent: 15 },
    { widthBdt: 500_000, ratePercent: 20 },
    { widthBdt: 2_000_000, ratePercent: 25 },
    { widthBdt: null, ratePercent: 30 },
  ],
  minimumTaxBdt: 5_000,
};

export type TaxWorking = {
  grossBdt: number;
  exemptBdt: number;
  taxableBdt: number;
  thresholdBdt: number;
  bands: Array<{ amountBdt: number; ratePercent: number; taxBdt: number }>;
  grossTaxBdt: number;
  rebateBdt: number;
  minimumApplied: boolean;
  taxBdt: number;
};

/** The year's tax on a year's salary. Whole taka throughout, rounded once per band. */
export function annualTax(grossBdt: number, category: TaxCategory, rebateBdt: number, rules: TaxRules = DEFAULT_TAX_RULES): TaxWorking {
  const gross = Math.max(0, Math.round(grossBdt));
  const exemptBdt = rules.exemptDivisor > 0 ? Math.min(Math.floor(gross / rules.exemptDivisor), rules.exemptCapBdt) : 0;
  const taxableBdt = gross - exemptBdt;
  const thresholdBdt = rules.thresholds[category];
  let left = Math.max(0, taxableBdt - thresholdBdt);
  const bands: TaxWorking['bands'] = [];
  for (const b of rules.bands) {
    if (left <= 0) break;
    const amountBdt = b.widthBdt === null ? left : Math.min(left, b.widthBdt);
    bands.push({ amountBdt, ratePercent: b.ratePercent, taxBdt: Math.round((amountBdt * b.ratePercent) / 100) });
    left -= amountBdt;
  }
  const grossTaxBdt = bands.reduce((s, b) => s + b.taxBdt, 0);
  const rebate = Math.min(Math.max(0, rebateBdt), grossTaxBdt);
  const afterRebate = grossTaxBdt - rebate;
  // The minimum is owed by anyone whose income is over the threshold, rebate or not.
  const owesMinimum = taxableBdt > thresholdBdt && afterRebate < rules.minimumTaxBdt;
  return { grossBdt: gross, exemptBdt, taxableBdt, thresholdBdt, bands, grossTaxBdt, rebateBdt: rebate, minimumApplied: owesMinimum, taxBdt: owesMinimum ? rules.minimumTaxBdt : afterRebate };
}

/** The twelve months of the tax year that starts in July of `startYear`, as YYYY-MM. */
export function taxYearMonths(startYear: number) {
  return Array.from({ length: 12 }, (_, i) => {
    const m = ((6 + i) % 12) + 1;
    return `${m >= 7 ? startYear : startYear + 1}-${String(m).padStart(2, '0')}`;
  });
}

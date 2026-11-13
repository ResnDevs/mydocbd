import { describe, expect, it } from 'vitest';
import { completedMonths, DEFAULT_GRATUITY, gratuityEarned, gratuityOwedOnLeaving } from '../../apps/api/src/lib/gratuity.js';

/**
 * Gratuity under the Bangladesh Labour Act 2006 §2(10) as read here: 30 days'
 * basic per completed year, or 45 days per year once service exceeds 10
 * years; nothing before one completed year. A day's basic is basic / 30.
 */
const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const P = DEFAULT_GRATUITY;

describe('completed months of service', () => {
  it('counts a month only once its day comes round again', () => {
    expect(completedMonths(d('2020-01-15'), d('2020-02-14'))).toBe(0);
    expect(completedMonths(d('2020-01-15'), d('2020-02-15'))).toBe(1);
    expect(completedMonths(d('2020-01-15'), d('2021-01-15'))).toBe(12);
    expect(completedMonths(d('2020-01-31'), d('2020-02-29'))).toBe(0);
    expect(completedMonths(d('2020-03-01'), d('2020-01-01'))).toBe(0);
  });
});

describe('owed on leaving', () => {
  it('is nothing before the first completed year', () => {
    expect(gratuityOwedOnLeaving(30_000, d('2024-01-01'), d('2024-12-31'), P)).toEqual({ completedYears: 0, owedBdt: 0 });
  });
  it('is 30 days of basic for each completed year', () => {
    // 30,000 basic: a day is 1,000; one year is 30 days.
    expect(gratuityOwedOnLeaving(30_000, d('2024-01-01'), d('2025-01-01'), P)).toEqual({ completedYears: 1, owedBdt: 30_000 });
    expect(gratuityOwedOnLeaving(30_000, d('2018-01-01'), d('2024-06-30'), P)).toEqual({ completedYears: 6, owedBdt: 180_000 });
  });
  it('is 45 days for every year once service exceeds ten', () => {
    // Exactly ten years does not exceed ten.
    expect(gratuityOwedOnLeaving(30_000, d('2010-01-01'), d('2020-01-01'), P)).toEqual({ completedYears: 10, owedBdt: 300_000 });
    expect(gratuityOwedOnLeaving(30_000, d('2010-01-01'), d('2021-01-01'), P)).toEqual({ completedYears: 11, owedBdt: 495_000 });
  });
  it("follows a clinic's own policy", () => {
    const own = { daysPerYear: 15, longServiceYears: 5, longServiceDaysPerYear: 30, minYears: 3 };
    expect(gratuityOwedOnLeaving(30_000, d('2020-01-01'), d('2022-01-01'), own).owedBdt).toBe(0);
    expect(gratuityOwedOnLeaving(30_000, d('2020-01-01'), d('2023-01-01'), own).owedBdt).toBe(45_000);
    expect(gratuityOwedOnLeaving(30_000, d('2014-01-01'), d('2020-01-01'), own).owedBdt).toBe(180_000);
  });
  it('rounds to whole taka', () => {
    expect(gratuityOwedOnLeaving(10_001, d('2020-01-01'), d('2021-01-01'), P).owedBdt).toBe(10_001);
    expect(gratuityOwedOnLeaving(10_005, d('2020-01-01'), d('2021-01-01'), { ...P, daysPerYear: 1 }).owedBdt).toBe(334);
  });
});

describe('earned to date, which the provision is brought to', () => {
  it('grows month by month at the yearly rate, before vesting too', () => {
    // A provision is a liability as it is earned; the one-year minimum decides only what is paid on leaving.
    expect(gratuityEarned(30_000, d('2024-01-01'), d('2024-07-01'), P)).toBe(15_000);
    expect(gratuityEarned(30_000, d('2024-01-01'), d('2025-01-01'), P)).toBe(30_000);
  });
  it('is at the long-service rate for all of it once service exceeds ten years', () => {
    expect(gratuityEarned(30_000, d('2010-01-01'), d('2020-01-01'), P)).toBe(300_000);
    expect(gratuityEarned(30_000, d('2010-01-01'), d('2020-02-01'), P)).toBe(Math.round(1000 * 45 * (121 / 12)));
  });
  it('is nothing before joining', () => {
    expect(gratuityEarned(30_000, d('2030-01-01'), d('2024-01-01'), P)).toBe(0);
  });
});

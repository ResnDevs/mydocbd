import type { Prisma } from '@connected-care/db';

/**
 * Gratuity: what an employee is owed for their service when they leave.
 *
 * The Bangladesh Labour Act 2006, §2(10), as read here: wages for at least 30
 * days for every completed year of service, or 45 days for every year when
 * service exceeds 10 years. Nothing is owed before the first completed year.
 * The wage is the basic, and a day's basic is basic / 30. A clinic may set
 * its own four numbers (GratuityPolicy). ⚠️ This reading -- in particular that
 * past ten years every year counts at 45 days, not only the years beyond ten
 * -- must be confirmed by an accountant before it is relied on.
 *
 * Two figures, because they answer two questions:
 *   gratuityOwedOnLeaving  what is paid out: completed years only, after vesting
 *   gratuityEarned         what the books carry as a liability: accrued month
 *                          by month as service is given, before vesting too,
 *                          since most staff who are employed today will vest
 */

export type GratuityRules = { daysPerYear: number; longServiceYears: number; longServiceDaysPerYear: number; minYears: number };

export const DEFAULT_GRATUITY: GratuityRules = { daysPerYear: 30, longServiceYears: 10, longServiceDaysPerYear: 45, minYears: 1 };

/** Whole months from `from` to `to`; a month is complete when its day comes round again. */
export function completedMonths(from: Date, to: Date): number {
  if (to <= from) return 0;
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  return Math.max(0, months);
}

const dailyBasic = (basicBdt: number) => basicBdt / 30;
const rateFor = (months: number, rules: GratuityRules) => (months > rules.longServiceYears * 12 ? rules.longServiceDaysPerYear : rules.daysPerYear);

/** Paid on leaving: completed years, nothing before the minimum. */
export function gratuityOwedOnLeaving(basicBdt: number, joinedAt: Date, leftOn: Date, rules: GratuityRules) {
  const months = completedMonths(joinedAt, leftOn);
  const completedYears = Math.floor(months / 12);
  if (completedYears < rules.minYears || completedYears === 0) return { completedYears, owedBdt: 0 };
  return { completedYears, owedBdt: Math.round(dailyBasic(basicBdt) * rateFor(months, rules) * completedYears) };
}

/** Earned by `asOf`, month by month: the figure the provision is brought to at each payroll. */
export function gratuityEarned(basicBdt: number, joinedAt: Date, asOf: Date, rules: GratuityRules): number {
  const months = completedMonths(joinedAt, asOf);
  if (months === 0) return 0;
  return Math.round(dailyBasic(basicBdt) * rateFor(months, rules) * (months / 12));
}

/** The clinic's own rules, or the Act's defaults. */
export async function gratuityRules(db: Prisma.TransactionClient, orgId: string): Promise<GratuityRules> {
  const row = await db.gratuityPolicy.findUnique({ where: { organizationId: orgId } });
  return row ? { daysPerYear: row.daysPerYear, longServiceYears: row.longServiceYears, longServiceDaysPerYear: row.longServiceDaysPerYear, minYears: row.minYears } : DEFAULT_GRATUITY;
}

/**
 * Quality control for the bench: is this control run acceptable?
 *
 * A control is a sample whose value is known. Run beside patient samples, it
 * says whether the method is still measuring what it measured when the lot's
 * mean and SD were established. The Westgard multirule reads the run just
 * recorded against the runs before it on the same lot, because a single value
 * a little off is noise and a pattern is not.
 *
 * These are the rules for one control level followed run after run. A
 * laboratory running two or three levels per run applies some of them across
 * levels as well; that is not done here, and the page says so.
 */

export type QcVerdict = { verdict: 'accept' | 'warning' | 'reject'; rule: string | null };

/** How far a value sits from the lot's mean, in the lot's standard deviations. */
export function zScore(value: number, mean: number, sd: number): number {
  if (!(sd > 0)) throw new Error('A control lot needs a standard deviation above zero');
  return (value - mean) / sd;
}

const sameSide = (zs: number[], beyond: number) => zs.every((z) => z > beyond) || zs.every((z) => z < -beyond);

/**
 * The verdict on the last run in `z`, given the earlier runs on the same lot,
 * oldest first. "Exceeds" is strict throughout: a control exactly on a limit
 * has not broken it.
 *
 * Rejections are checked from the most serious down, so the rule named is the
 * one a reviewer should look at first:
 *   1-3s  this control is beyond 3 SD                     (random error)
 *   2-2s  this and the last are beyond 2 SD, same side    (systematic error)
 *   R-4s  this and the last are beyond 2 SD, opposite     (random error)
 *   4-1s  the last four are beyond 1 SD, same side        (systematic error)
 *   10x   the last ten are on the same side of the mean   (systematic error)
 * and one warning:
 *   1-2s  this control is beyond 2 SD
 */
export function westgard(z: number[]): QcVerdict {
  if (z.length === 0) throw new Error('No control run to judge');
  const now = z[z.length - 1]!;
  const last = (n: number) => (z.length >= n ? z.slice(-n) : null);
  const reject = (rule: string): QcVerdict => ({ verdict: 'reject', rule });

  if (Math.abs(now) > 3) return reject('1-3s');
  const two = last(2);
  if (two && sameSide(two, 2)) return reject('2-2s');
  if (two && ((two[0]! > 2 && two[1]! < -2) || (two[0]! < -2 && two[1]! > 2))) return reject('R-4s');
  const four = last(4);
  if (four && sameSide(four, 1)) return reject('4-1s');
  const ten = last(10);
  if (ten && sameSide(ten, 0)) return reject('10x');
  if (Math.abs(now) > 2) return { verdict: 'warning', rule: '1-2s' };
  return { verdict: 'accept', rule: null };
}

/** How many earlier runs the longest rule reads. */
export const QC_LOOKBACK = 9;

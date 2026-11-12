import { describe, expect, it } from 'vitest';
import { westgard, zScore } from '../../apps/api/src/lib/lab-qc.js';

/**
 * The Westgard multirule for one control level followed run after run. Each
 * rule is checked at its edge: "exceeds" is strict, so a control exactly on a
 * limit has not broken it.
 */
const run = (...z: number[]) => westgard(z);

describe('z score', () => {
  it('is the distance from the lot mean in standard deviations', () => {
    expect(zScore(110, 100, 5)).toBe(2);
    expect(zScore(92.5, 100, 5)).toBe(-1.5);
  });
  it('refuses a lot without a spread', () => {
    expect(() => zScore(1, 1, 0)).toThrow();
  });
});

describe('westgard', () => {
  it('accepts a control within 2 SD', () => {
    expect(run(0.4)).toEqual({ verdict: 'accept', rule: null });
    expect(run(2)).toEqual({ verdict: 'accept', rule: null });
    expect(run(-2)).toEqual({ verdict: 'accept', rule: null });
  });

  it('1-2s: one control beyond 2 SD is a warning, not a rejection', () => {
    expect(run(2.01)).toEqual({ verdict: 'warning', rule: '1-2s' });
    expect(run(0.1, -2.5)).toEqual({ verdict: 'warning', rule: '1-2s' });
  });

  it('1-3s: one control beyond 3 SD rejects the run', () => {
    expect(run(3)).toEqual({ verdict: 'warning', rule: '1-2s' });
    expect(run(3.01)).toEqual({ verdict: 'reject', rule: '1-3s' });
    expect(run(0, -3.2)).toEqual({ verdict: 'reject', rule: '1-3s' });
  });

  it('2-2s: two in a row beyond 2 SD on the same side', () => {
    expect(run(2.1, 2.2)).toEqual({ verdict: 'reject', rule: '2-2s' });
    expect(run(-2.1, -2.2)).toEqual({ verdict: 'reject', rule: '2-2s' });
    // The one before was exactly on the limit: only this one is out.
    expect(run(2, 2.2)).toEqual({ verdict: 'warning', rule: '1-2s' });
    // Not consecutive.
    expect(run(2.1, 0, 2.2)).toEqual({ verdict: 'warning', rule: '1-2s' });
  });

  it('R-4s: two in a row beyond 2 SD on opposite sides', () => {
    expect(run(2.1, -2.2)).toEqual({ verdict: 'reject', rule: 'R-4s' });
    expect(run(-2.3, 2.1)).toEqual({ verdict: 'reject', rule: 'R-4s' });
  });

  it('4-1s: four in a row beyond 1 SD on the same side', () => {
    expect(run(1.1, 1.2, 1.3, 1.1)).toEqual({ verdict: 'reject', rule: '4-1s' });
    expect(run(-1.1, -1.2, -1.3, -1.1)).toEqual({ verdict: 'reject', rule: '4-1s' });
    expect(run(1.1, 1.2, 1.3)).toEqual({ verdict: 'accept', rule: null });
    expect(run(1.1, 1, 1.3, 1.1)).toEqual({ verdict: 'accept', rule: null });
    expect(run(1.1, -1.2, 1.3, 1.1)).toEqual({ verdict: 'accept', rule: null });
  });

  it('10x: ten in a row on the same side of the mean', () => {
    const nine = [0.1, 0.2, 0.1, 0.3, 0.2, 0.1, 0.4, 0.2, 0.1];
    expect(run(...nine)).toEqual({ verdict: 'accept', rule: null });
    expect(run(...nine, 0.2)).toEqual({ verdict: 'reject', rule: '10x' });
    expect(run(...nine.map((z) => -z), -0.2)).toEqual({ verdict: 'reject', rule: '10x' });
    // On the mean is on neither side.
    expect(run(...nine.slice(1), 0, 0.2)).toEqual({ verdict: 'accept', rule: null });
  });

  it('names the most serious rule when several are broken', () => {
    expect(run(2.5, 3.5)).toEqual({ verdict: 'reject', rule: '1-3s' });
    expect(run(1.5, 1.5, 2.2, 2.3)).toEqual({ verdict: 'reject', rule: '2-2s' });
  });

  it('judges only the run just recorded: an earlier rejection does not reject this one', () => {
    expect(run(3.5, 0.2)).toEqual({ verdict: 'accept', rule: null });
  });

  it('has nothing to judge without a run', () => {
    expect(() => westgard([])).toThrow();
  });
});

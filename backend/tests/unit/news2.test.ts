import { describe, expect, it } from 'vitest';
import { news2, riskBand, type ObservationSet } from '../../apps/api/src/routes/observations.js';

/**
 * NEWS2 (SpO2 scale 1), checked at every band edge from the published chart.
 * Each case moves one parameter away from a set that scores zero.
 */
const normal: ObservationSet = { respiratoryRate: 16, spo2: 98, onOxygen: false, systolicBp: 120, heartRate: 70, consciousness: 'A', temperature: 37 };
const score = (change: Partial<ObservationSet>) => news2({ ...normal, ...change }).score;

describe('NEWS2', () => {
  it('scores a normal set zero', () => {
    expect(news2(normal)).toEqual({ score: 0, redFlag: false });
  });

  it.each([
    [{ respiratoryRate: 8 }, 3], [{ respiratoryRate: 9 }, 1], [{ respiratoryRate: 11 }, 1], [{ respiratoryRate: 12 }, 0],
    [{ respiratoryRate: 20 }, 0], [{ respiratoryRate: 21 }, 2], [{ respiratoryRate: 24 }, 2], [{ respiratoryRate: 25 }, 3],
    [{ spo2: 91 }, 3], [{ spo2: 92 }, 2], [{ spo2: 93 }, 2], [{ spo2: 94 }, 1], [{ spo2: 95 }, 1], [{ spo2: 96 }, 0],
    [{ onOxygen: true }, 2],
    [{ systolicBp: 90 }, 3], [{ systolicBp: 91 }, 2], [{ systolicBp: 100 }, 2], [{ systolicBp: 101 }, 1], [{ systolicBp: 110 }, 1],
    [{ systolicBp: 111 }, 0], [{ systolicBp: 219 }, 0], [{ systolicBp: 220 }, 3],
    [{ heartRate: 40 }, 3], [{ heartRate: 41 }, 1], [{ heartRate: 50 }, 1], [{ heartRate: 51 }, 0], [{ heartRate: 90 }, 0],
    [{ heartRate: 91 }, 1], [{ heartRate: 110 }, 1], [{ heartRate: 111 }, 2], [{ heartRate: 130 }, 2], [{ heartRate: 131 }, 3],
    [{ consciousness: 'C' }, 3], [{ consciousness: 'V' }, 3], [{ consciousness: 'P' }, 3], [{ consciousness: 'U' }, 3],
    [{ temperature: 35.0 }, 3], [{ temperature: 35.1 }, 1], [{ temperature: 36.0 }, 1], [{ temperature: 36.1 }, 0],
    [{ temperature: 38.0 }, 0], [{ temperature: 38.1 }, 1], [{ temperature: 39.0 }, 1], [{ temperature: 39.1 }, 2],
  ] as Array<[Partial<ObservationSet>, number]>)('%o scores %i', (change, expected) => {
    expect(score(change)).toBe(expected);
  });

  it('adds the parameters and flags any single 3', () => {
    expect(news2({ ...normal, respiratoryRate: 22, onOxygen: true, heartRate: 115 })).toEqual({ score: 6, redFlag: false });
    expect(news2({ ...normal, consciousness: 'V' })).toEqual({ score: 3, redFlag: true });
  });

  it('bands the response: a single 3 lifts low to low-medium', () => {
    expect([riskBand(0, false), riskBand(4, false), riskBand(3, true), riskBand(5, false), riskBand(6, true), riskBand(7, false)]).toEqual([
      'low', 'low', 'low-medium', 'medium', 'medium', 'high',
    ]);
  });
});

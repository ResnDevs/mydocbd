import { describe, expect, it } from 'vitest';
import { aldreteTotal, mayLeaveRecovery } from '../../apps/api/src/lib/aldrete.js';

describe('Modified Aldrete', () => {
  const full = { activity: 2, respiration: 2, circulation: 2, consciousness: 2, saturation: 2 };

  it('sums five items of 0 to 2', () => {
    expect(aldreteTotal(full)).toBe(10);
    expect(aldreteTotal({ ...full, consciousness: 1, saturation: 0 })).toBe(7);
  });

  it('refuses a score outside 0 to 2', () => {
    expect(() => aldreteTotal({ ...full, activity: 3 })).toThrow(/activity/);
    expect(() => aldreteTotal({ ...full, saturation: -1 })).toThrow();
    expect(() => aldreteTotal({ ...full, respiration: 1.5 })).toThrow();
  });

  it('lets a patient leave for a ward or home at 9 or more, for critical care at any score', () => {
    expect(mayLeaveRecovery('ward', 9)).toBe(true);
    expect(mayLeaveRecovery('home', 8)).toBe(false);
    expect(mayLeaveRecovery('ward', null)).toBe(false);
    expect(mayLeaveRecovery('icu', 3)).toBe(true);
    expect(mayLeaveRecovery('icu', null)).toBe(true);
  });
});

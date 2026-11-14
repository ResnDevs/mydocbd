import { describe, expect, it } from 'vitest';
import { compatibility, groupsCompatible } from '../../apps/api/src/lib/blood-compatibility.js';

/**
 * The ABO and Rh tables the crossmatch refuses to contradict, written out from
 * the standard charts rather than derived, so an error in the rule shows here.
 */
const GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

/** Recipient -> the red-cell donors they may receive. */
const RED_CELLS: Record<string, string[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': GROUPS,
};

/** Recipient ABO -> plasma donor ABO. Rh does not apply. */
const PLASMA: Record<string, string[]> = { O: ['O', 'A', 'B', 'AB'], A: ['A', 'AB'], B: ['B', 'AB'], AB: ['AB'] };
const abo = (g: string) => g.slice(0, -1);
const rhNeg = (g: string) => g.endsWith('-');
const verdict = (component: string, unit: string, patient: string, extra: { sex?: string; age?: number } = {}) => compatibility(component, unit, { blood: patient, ...extra })?.verdict;

describe('blood group compatibility', () => {
  it('follows the red-cell chart for packed red cells', () => {
    for (const patient of GROUPS) {
      for (const unit of GROUPS) expect(verdict('packed_red_cells', unit, patient), `${unit} -> ${patient}`).toBe(RED_CELLS[patient]!.includes(unit) ? 'compatible' : 'incompatible');
    }
  });

  it('takes whole blood ABO-identical, and a red-cell-compatible other group only with a note', () => {
    for (const patient of GROUPS) {
      for (const unit of GROUPS) {
        const expected = !RED_CELLS[patient]!.includes(unit) ? 'incompatible' : abo(unit) === abo(patient) ? 'compatible' : 'acceptable_with_note';
        expect(verdict('whole_blood', unit, patient), `${unit} whole blood -> ${patient}`).toBe(expected);
      }
    }
  });

  it.each(['plasma', 'cryoprecipitate'])('reverses for %s, whatever the Rh', (component) => {
    for (const patient of GROUPS) {
      for (const unit of GROUPS) expect(verdict(component, unit, patient), `${unit} ${component} -> ${patient}`).toBe(PLASMA[abo(patient)]!.includes(abo(unit)) ? 'compatible' : 'incompatible');
    }
  });

  it('takes platelets ABO-identical, plasma-compatible with a note, and nothing else', () => {
    for (const patient of GROUPS) {
      for (const unit of GROUPS) {
        const fits = PLASMA[abo(patient)]!.includes(abo(unit));
        const noted = abo(unit) !== abo(patient) || (rhNeg(patient) && !rhNeg(unit));
        const expected = !fits ? 'incompatible' : noted ? 'acceptable_with_note' : 'compatible';
        expect(verdict('platelets', unit, patient), `${unit} platelets -> ${patient}`).toBe(expected);
      }
    }
  });

  it('names anti-D for Rh-positive platelets to an Rh-negative woman of child-bearing age', () => {
    const note = (sex: string, age: number) => {
      const v = compatibility('platelets', 'A+', { blood: 'A-', sex, age });
      return v?.verdict === 'acceptable_with_note' ? v.note : '';
    };
    expect(note('F', 28)).toContain('give anti-D');
    expect(note('F', 12)).toContain('give anti-D');
    expect(note('F', 50)).toContain('give anti-D');
    expect(note('F', 51)).toContain('consider anti-D');
    expect(note('F', 11)).toContain('consider anti-D');
    expect(note('M', 28)).toContain('consider anti-D');
  });

  it('refuses to decide without a recorded group or a known component', () => {
    expect(compatibility('packed_red_cells', 'O-', { blood: 'Unknown' })).toBeNull();
    expect(compatibility('packed_red_cells', 'O-', { blood: '' })).toBeNull();
    expect(compatibility('granulocytes', 'O-', { blood: 'O-' })).toBeNull();
  });

  it('answers yes or no for the callers that only need that', () => {
    expect(groupsCompatible('whole_blood', 'O-', 'A+')).toBe(true);
    expect(groupsCompatible('platelets', 'O+', 'A+')).toBe(false);
    expect(groupsCompatible('packed_red_cells', 'O-', 'Unknown')).toBeNull();
  });
});

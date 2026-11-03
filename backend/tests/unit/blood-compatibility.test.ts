import { describe, expect, it } from 'vitest';
import { groupsCompatible } from '../../apps/api/src/routes/blood-bank.js';

/**
 * The ABO and Rh table the crossmatch refuses to contradict, written out from
 * the standard chart rather than derived, so an error in the rule shows here.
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

describe('blood group compatibility', () => {
  it.each(['packed_red_cells', 'whole_blood'])('follows the red-cell chart for %s', (component) => {
    for (const patient of GROUPS) {
      for (const unit of GROUPS) expect(groupsCompatible(component, unit, patient), `${unit} -> ${patient}`).toBe(RED_CELLS[patient]!.includes(unit));
    }
  });

  it('reverses for plasma, whatever the Rh', () => {
    for (const patient of GROUPS) {
      for (const unit of GROUPS) expect(groupsCompatible('plasma', unit, patient), `${unit} plasma -> ${patient}`).toBe(PLASMA[abo(patient)]!.includes(abo(unit)));
    }
  });

  it('refuses to decide without a recorded group', () => {
    expect(groupsCompatible('packed_red_cells', 'O-', 'Unknown')).toBeNull();
    expect(groupsCompatible('packed_red_cells', 'O-', '')).toBeNull();
  });
});

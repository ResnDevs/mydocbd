/**
 * Whether a unit's ABO and Rh group may go to a patient, by component.
 *
 * Red cells carry the donor's antigens, so the recipient must share them, and
 * an Rh-negative recipient takes Rh-negative cells. Plasma (and
 * cryoprecipitate, made from it) carries the donor's antibodies, so the rule
 * reverses and Rh does not apply. Whole blood carries both, so only the
 * identical group is plainly compatible. Platelets are best ABO-identical;
 * a plasma-compatible unit is accepted with a note; Rh-positive platelets to an
 * Rh-negative patient carry a note, naming anti-D for a woman who may still
 * bear children.
 *
 * ⚠️ Written from the published tables, not validated by a transfusion
 * specialist; the blood bank is not cleared for clinical use until it is.
 */

export type Verdict = { verdict: 'compatible' } | { verdict: 'acceptable_with_note'; note: string } | { verdict: 'incompatible'; reason: string };
export type Recipient = { blood: string | null | undefined; sex?: string | null; age?: number | null };

const ABO: Record<string, Set<string>> = { A: new Set(['A']), B: new Set(['B']), AB: new Set(['A', 'B']), O: new Set() };

export function parseGroup(g: string | null | undefined) {
  const m = /^(AB|A|B|O)([+-])$/.exec((g ?? '').trim().toUpperCase());
  return m ? { abo: m[1]!, rhPositive: m[2] === '+' } : null;
}

const subset = (a: Set<string>, b: Set<string>) => [...a].every((x) => b.has(x));
/** The donor's red cells carry nothing the recipient lacks. */
const redCellsFit = (unit: string, patient: string) => subset(ABO[unit]!, ABO[patient]!);
/** The donor's plasma has no antibody against the recipient's antigens. */
const plasmaFits = (unit: string, patient: string) => subset(ABO[patient]!, ABO[unit]!);

/** Female, 12 to 50: a woman who may still bear children, for whom anti-D sensitisation matters. */
const childBearing = (p: Recipient) => (p.sex ?? '').toUpperCase().startsWith('F') && typeof p.age === 'number' && p.age >= 12 && p.age <= 50;

export function compatibility(component: string, unitGroup: string, patient: Recipient): Verdict | null {
  const unit = parseGroup(unitGroup);
  const recipient = parseGroup(patient.blood);
  if (!unit || !recipient) return null;
  const label = `${unitGroup} ${component.replace(/_/g, ' ')}`;
  const no = (why: string): Verdict => ({ verdict: 'incompatible', reason: `A ${label} unit cannot go to a ${patient.blood} patient: ${why}` });

  switch (component) {
    case 'packed_red_cells':
      if (!redCellsFit(unit.abo, recipient.abo)) return no('ABO');
      if (unit.rhPositive && !recipient.rhPositive) return no('Rh');
      return { verdict: 'compatible' };
    case 'whole_blood':
      if (!redCellsFit(unit.abo, recipient.abo)) return no('ABO');
      if (unit.rhPositive && !recipient.rhPositive) return no('Rh');
      if (unit.abo !== recipient.abo) return { verdict: 'acceptable_with_note', note: 'Whole blood of another ABO group carries plasma against the patient’s cells; ABO-identical is preferred' };
      return { verdict: 'compatible' };
    case 'plasma':
    case 'cryoprecipitate':
      return plasmaFits(unit.abo, recipient.abo) ? { verdict: 'compatible' } : no('the donor plasma is against the patient’s ABO group');
    case 'platelets': {
      if (unit.abo !== recipient.abo && !plasmaFits(unit.abo, recipient.abo)) return no('ABO non-identical and not plasma-compatible');
      const notes: string[] = [];
      if (unit.abo !== recipient.abo) notes.push('ABO non-identical platelets (plasma-compatible); identical is preferred');
      if (unit.rhPositive && !recipient.rhPositive) {
        notes.push(childBearing(patient) ? 'Rh-positive platelets to an Rh-negative woman of child-bearing age: give anti-D immunoglobulin' : 'Rh-positive platelets to an Rh-negative patient: consider anti-D immunoglobulin');
      }
      return notes.length ? { verdict: 'acceptable_with_note', note: notes.join('. ') } : { verdict: 'compatible' };
    }
    default:
      return null;
  }
}

/** Yes or no, for callers that only need to know whether it may go at all. */
export function groupsCompatible(component: string, unitGroup: string, patientGroup: string): boolean | null {
  const v = compatibility(component, unitGroup, { blood: patientGroup });
  return v === null ? null : v.verdict !== 'incompatible';
}

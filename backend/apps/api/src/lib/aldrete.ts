/**
 * The Modified Aldrete score (Aldrete 1995), recorded in the recovery room.
 * Five items, each 0 to 2: activity, respiration, circulation, consciousness
 * and oxygen saturation. A total of 9 or more is the usual threshold for
 * leaving recovery for a ward or home; a patient going to critical care may
 * leave at any score. A clinic's own protocol governs, not this file.
 */
export const ALDRETE_ITEMS = ['activity', 'respiration', 'circulation', 'consciousness', 'saturation'] as const;
export type AldreteItem = (typeof ALDRETE_ITEMS)[number];
export type AldreteScores = Record<AldreteItem, number>;

export const ALDRETE_DISCHARGE = 9;

export function aldreteTotal(s: AldreteScores) {
  for (const item of ALDRETE_ITEMS) {
    const v = s[item];
    if (!Number.isInteger(v) || v < 0 || v > 2) throw Object.assign(new Error(`${item} is scored 0, 1 or 2`), { statusCode: 400 });
  }
  return ALDRETE_ITEMS.reduce((t, item) => t + s[item], 0);
}

/** Whether a patient may leave recovery for `destination` on this latest total. */
export const mayLeaveRecovery = (destination: 'ward' | 'home' | 'icu', latestTotal: number | null) =>
  destination === 'icu' || (latestTotal !== null && latestTotal >= ALDRETE_DISCHARGE);

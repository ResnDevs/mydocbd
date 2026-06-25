/** Common chief complaints / initial impressions at booking or check-in */
export const INITIAL_DIAGNOSIS_OPTIONS = [
  'Fever',
  'Cough / cold',
  'Chest pain',
  'Breathing difficulty',
  'Abdominal pain',
  'Headache',
  'Hypertension follow-up',
  'Diabetes follow-up',
  'Skin problem',
  'Joint / back pain',
  'Pregnancy check-up',
  'Child wellness visit',
  'Other',
] as const;

export type InitialDiagnosisOption = (typeof INITIAL_DIAGNOSIS_OPTIONS)[number];

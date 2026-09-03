export const COMMON_LAB_TESTS = [
  'CBC',
  'RBS / FBS',
  'HbA1c',
  'Lipid profile',
  'LFT',
  'RFT / Creatinine',
  'Urine R/E',
  'TSH',
  'ESR',
  'CRP',
  'Dengue NS1',
  'Blood grouping',
  'ECG',
  'Chest X-Ray',
  'USG whole abdomen',
] as const;

export const LAB_STATUS_LABEL: Record<string, string> = {
  requested: 'Requested',
  scheduled: 'Scheduled',
  sample_collected: 'Sample collected',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

import type { HistoryEvent } from '@connected-care/types';

export interface DoctorRef {
  name: string;
  specialty: string;
  colors: [string, string];
}

export const doctorMap: Record<string, DoctorRef> = {
  RA: { name: 'Dr. Rezaul Ahmed', specialty: 'Cardiology', colors: ['#8CB9F3', '#252B60'] },
  SK: { name: 'Dr. Sadia Karim', specialty: 'Endocrinology', colors: ['#A6CCC1', '#3F7A68'] },
  MH: { name: 'Dr. Mahbub Hasan', specialty: 'Internal Medicine', colors: ['#E6C3CC', '#8a3556'] },
};

/** Chronological events for Md. Shahidul Islam (P-1042) — newest first. */
export const historyEvents: HistoryEvent[] = [
  {
    id: 'e1',
    type: 'Prescription',
    cat: 'rx',
    date: '12',
    mon: 'Mar',
    monFull: 'March 2026',
    year: '2026',
    doc: 'RA',
    icon: 'rx',
    color: ['var(--tint-primary)', 'var(--color-primary)'],
    dx: 'Essential Hypertension (uncontrolled), Type 2 Diabetes Mellitus',
    summary:
      'BP elevated at 148/92. Up-titrated Amlodipine and added Metformin XR. Advised low-salt diet and home BP monitoring.',
    meds: [
      ['Amdocal', 'Amlodipine 10mg', '1+0+0', 'After breakfast', '30 days'],
      ['Comet XR', 'Metformin 1000mg', '1+0+1', 'After meal', '30 days'],
      ['Atova', 'Atorvastatin 20mg', '0+0+1', 'At night', '30 days'],
    ],
    advice: ['Low-salt diet (<5g/day)', 'Home BP log twice daily', 'Brisk walk 30 min/day', 'Avoid red meat'],
    investigations: ['Serum Creatinine', 'Fasting Lipid Profile', 'HbA1c (repeat 3 months)'],
    follow: '12 Jun 2026',
  },
  {
    id: 'e2',
    type: 'Report uploaded',
    cat: 'report',
    date: '12',
    mon: 'Mar',
    monFull: 'March 2026',
    year: '2026',
    doc: 'RA',
    icon: 'report',
    color: ['var(--tint-blue)', '#2563A8'],
    summary: 'Fasting lipid profile and HbA1c collected at Popular Diagnostics, Dhanmondi.',
    attach: [
      {
        n: 'Lipid Profile.pdf',
        m: 'Popular Diagnostics · 2 pages',
        kind: 'pdf',
        findings:
          'Total Cholesterol 248 mg/dL (high), LDL 162 mg/dL (high), HDL 38 mg/dL (low), Triglycerides 210 mg/dL.',
      },
      {
        n: 'HbA1c Report.pdf',
        m: 'Popular Diagnostics · 1 page',
        kind: 'pdf',
        findings: 'HbA1c 7.8% — above target (<7%). Estimated avg glucose 177 mg/dL.',
      },
    ],
  },
  {
    id: 'e3',
    type: 'Appointment completed',
    cat: 'appt',
    date: '12',
    mon: 'Mar',
    monFull: 'March 2026',
    year: '2026',
    doc: 'RA',
    icon: 'appt',
    color: ['var(--tint-mint)', '#3F7A68'],
    summary:
      'In-person consultation at Dhanmondi Chamber. Token A-12. Chief complaint: headache, occasional dizziness.',
    status: ['b-success', 'Completed'],
  },
  {
    id: 'e4',
    type: 'Follow-up scheduled',
    cat: 'follow',
    date: '12',
    mon: 'Mar',
    monFull: 'March 2026',
    year: '2026',
    doc: 'RA',
    icon: 'followup',
    color: ['var(--tint-yellow)', '#8A7515'],
    summary: 'Follow-up booked for blood pressure and glycemic review in 3 months.',
    status: ['b-yellow', '12 Jun 2026'],
  },
  {
    id: 'e5',
    type: 'Scanned old prescription',
    cat: 'scan',
    date: '28',
    mon: 'Jan',
    monFull: 'January 2026',
    year: '2026',
    doc: 'MH',
    icon: 'scan',
    color: ['var(--tint-pink)', '#8a3556'],
    summary:
      'Patient uploaded a previous prescription from Square Hospital (Dr. M. Hasan). Digitized text marked unverified pending review.',
    attach: [
      {
        n: 'Old Rx — Square Hospital.jpg',
        m: 'Uploaded by patient · unverified',
        kind: 'img',
        findings:
          'Handwritten Rx: Losartan 50mg, Glimepiride 2mg. Digitization unverified — confirm before reuse.',
      },
    ],
    unverified: true,
  },
  {
    id: 'e6',
    type: 'Prescription',
    cat: 'rx',
    date: '15',
    mon: 'Dec',
    monFull: 'December 2025',
    year: '2025',
    doc: 'SK',
    icon: 'rx',
    color: ['var(--tint-primary)', 'var(--color-primary)'],
    dx: 'Type 2 Diabetes Mellitus — newly diagnosed',
    summary:
      'Initiated on Metformin 500mg after FBS 168 / 2hABF 244. Counselled on diet and self-monitoring of blood glucose.',
    meds: [
      ['Comet', 'Metformin 500mg', '1+0+1', 'After meal', '30 days'],
      ['Neuro-B', 'Vitamin B complex', '1+0+0', 'After breakfast', '30 days'],
    ],
    advice: ['Sugar-free diet', 'SMBG twice weekly', 'Foot care'],
    investigations: ['HbA1c', 'Serum Creatinine', 'Urine R/E'],
    follow: '15 Mar 2026',
  },
  {
    id: 'e7',
    type: 'Report uploaded',
    cat: 'report',
    date: '14',
    mon: 'Dec',
    monFull: 'December 2025',
    year: '2025',
    doc: 'SK',
    icon: 'report',
    color: ['var(--tint-blue)', '#2563A8'],
    summary: 'Blood glucose panel from Ibn Sina Diagnostic, Dhanmondi.',
    attach: [
      {
        n: 'Blood Glucose (F & 2h ABF).pdf',
        m: 'Ibn Sina · 1 page',
        kind: 'pdf',
        findings: 'FBS 168 mg/dL (high), 2h ABF 244 mg/dL (high). Consistent with diabetes mellitus.',
      },
    ],
  },
  {
    id: 'e8',
    type: 'Prescription',
    cat: 'rx',
    date: '02',
    mon: 'Aug',
    monFull: 'August 2025',
    year: '2025',
    doc: 'RA',
    icon: 'rx',
    color: ['var(--tint-primary)', 'var(--color-primary)'],
    dx: 'Essential Hypertension — first diagnosis',
    summary: 'BP 150/95 on two readings. Started Amlodipine 5mg. Lifestyle modification advised.',
    meds: [['Amdocal', 'Amlodipine 5mg', '1+0+0', 'After breakfast', '30 days']],
    advice: ['Reduce salt', 'Weight loss', 'Regular exercise'],
    investigations: ['ECG', 'Serum Electrolytes', 'Lipid Profile'],
    follow: '02 Nov 2025',
  },
  {
    id: 'e9',
    type: 'Appointment completed',
    cat: 'appt',
    date: '02',
    mon: 'Aug',
    monFull: 'August 2025',
    year: '2025',
    doc: 'RA',
    icon: 'appt',
    color: ['var(--tint-mint)', '#3F7A68'],
    summary:
      'First visit to Connected Care. Registered by reception. ECG done in-chamber — normal sinus rhythm.',
    status: ['b-success', 'Completed'],
  },
];

export const rxList = historyEvents.filter((e) => e.cat === 'rx');
export const reportList = historyEvents.filter((e) => e.cat === 'report');

export const appointmentHistory = [
  {
    date: '12 Mar 2026',
    type: 'Follow-up',
    doc: 'RA',
    chamber: 'Dhanmondi Chamber',
    token: 'A-12',
    status: ['b-success', 'Completed'] as [string, string],
  },
  {
    date: '15 Dec 2025',
    type: 'New visit',
    doc: 'SK',
    chamber: 'Popular, Dhanmondi',
    token: 'B-08',
    status: ['b-success', 'Completed'] as [string, string],
  },
  {
    date: '02 Aug 2025',
    type: 'New visit',
    doc: 'RA',
    chamber: 'Dhanmondi Chamber',
    token: 'A-03',
    status: ['b-success', 'Completed'] as [string, string],
  },
  {
    date: '12 Jun 2026',
    type: 'Follow-up',
    doc: 'RA',
    chamber: 'Dhanmondi Chamber',
    token: '—',
    status: ['b-yellow', 'Scheduled'] as [string, string],
  },
];

export const medicationHistory = [
  {
    n: 'Amlodipine',
    brand: 'Amdocal',
    cls: 'Calcium channel blocker',
    since: 'Aug 2025',
    status: ['b-success', 'Active'] as [string, string],
    note: '10mg · 1+0+0',
  },
  {
    n: 'Metformin XR',
    brand: 'Comet XR',
    cls: 'Biguanide',
    since: 'Mar 2026',
    status: ['b-success', 'Active'] as [string, string],
    note: '1000mg · 1+0+1',
  },
  {
    n: 'Atorvastatin',
    brand: 'Atova',
    cls: 'Statin',
    since: 'Mar 2026',
    status: ['b-success', 'Active'] as [string, string],
    note: '20mg · 0+0+1',
  },
  {
    n: 'Metformin',
    brand: 'Comet',
    cls: 'Biguanide',
    since: 'Dec 2025',
    status: ['b-muted', 'Replaced'] as [string, string],
    note: '500mg → switched to XR',
  },
  {
    n: 'Vitamin B complex',
    brand: 'Neuro-B',
    cls: 'Supplement',
    since: 'Dec 2025',
    status: ['b-muted', 'Stopped'] as [string, string],
    note: 'Course completed',
  },
];

export const followUpList = [
  {
    date: '12 Jun 2026',
    reason: 'BP + glycemic review',
    doc: 'RA',
    status: ['b-yellow', 'Upcoming'] as [string, string],
  },
  {
    date: '15 Mar 2026',
    reason: 'Diabetes review',
    doc: 'SK',
    status: ['b-success', 'Completed'] as [string, string],
  },
  {
    date: '02 Nov 2025',
    reason: 'Hypertension review',
    doc: 'RA',
    status: ['b-success', 'Completed'] as [string, string],
  },
];

/** History keyed by patient id — prototype only has full history for P-1042. */
export const historyByPatient: Record<string, HistoryEvent[]> = {
  'P-1042': historyEvents,
};

export function getHistoryForPatient(patientId: string): HistoryEvent[] {
  return historyByPatient[patientId] ?? [];
}

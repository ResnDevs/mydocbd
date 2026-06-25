import type { QueueEntry } from '@connected-care/types';

export interface QueueVitals {
  complaint?: string;
  bp?: string;
  pulse?: string;
  sugar?: string;
  temp?: string;
  weight?: string;
  spo2?: string;
  dx?: string;
  notes?: string;
  takenAt?: string;
  by?: string;
}

export interface QueuePatientRaw {
  token: string;
  name: string;
  ageMeta: string;
  reason: string;
  waitMinutes: number;
  bloodGroup?: string;
  lastVisit?: string;
  allergy?: string;
  vitals?: QueueVitals | null;
}

export interface ArrivedPatient {
  name: string;
  ageMeta: string;
  appointment: string;
}

export interface QueueState {
  current: QueuePatientRaw | null;
  waiting: QueuePatientRaw[];
  arrived: ArrivedPatient[];
  completed: Array<{ token: string; name: string; ageMeta: string }>;
  nextTokenNumber: number;
  paused: boolean;
}

const PALETTE: Array<{ tint: string; textColor: string }> = [
  { tint: 'var(--tint-blue)', textColor: '#2563A8' },
  { tint: 'var(--tint-mint)', textColor: '#3F7A68' },
  { tint: 'var(--tint-pink)', textColor: '#8a3556' },
  { tint: 'var(--tint-yellow)', textColor: '#8A7515' },
  { tint: 'var(--tint-orange)', textColor: '#C2410C' },
  { tint: 'var(--tint-primary)', textColor: '#252B60' },
];

/** Shared mutable queue state — synced between doctor and assistant portals. */
export const queueState: QueueState = {
  current: {
    token: 'A-12',
    name: 'Md. Shahidul Islam',
    ageMeta: '52y, M',
    reason: 'Follow-up · Hypertension',
    waitMinutes: 9,
    bloodGroup: 'B+',
    lastVisit: '12 Mar 2026',
    allergy: 'Penicillin',
    vitals: {
      complaint: 'Headache, occasional dizziness',
      bp: '148/92',
      pulse: '78',
      sugar: '7.2',
      temp: '36.8',
      spo2: '98',
      weight: '72',
      dx: 'Essential hypertension — uncontrolled',
      notes: 'Patient reports adherence to morning doses.',
      takenAt: '2026-05-31T10:42:00.000Z',
      by: 'Nusrat Ara',
    },
  },
  waiting: [
    { token: 'A-13', name: 'Rokeya Begum', ageMeta: '61y, F', reason: 'New visit · Chest pain', waitMinutes: 8 },
    { token: 'A-14', name: 'Tanvir Hasan', ageMeta: '34y, M', reason: 'Report review · Lipid profile', waitMinutes: 12 },
    { token: 'A-15', name: 'Nasrin Akter', ageMeta: '29y, F', reason: 'New visit · Palpitation', waitMinutes: 15 },
    { token: 'A-16', name: 'Jahangir Alam', ageMeta: '58y, M', reason: 'Follow-up · IHD', waitMinutes: 19 },
    { token: 'A-17', name: 'Shirin Sultana', ageMeta: '47y, F', reason: 'New · Hypertension', waitMinutes: 23 },
    { token: 'A-18', name: 'Kamal Uddin', ageMeta: '63y, M', reason: 'Follow-up · AF', waitMinutes: 27 },
  ],
  arrived: [
    { name: 'Tanvir Hasan', ageMeta: '34y, M', appointment: '10:00 · Report review' },
    { name: 'Farhana Yasmin', ageMeta: '41y, F', appointment: '11:30 · Echo review' },
    { name: 'Abdul Karim', ageMeta: '68y, M', appointment: '11:50 · Follow-up' },
  ],
  completed: [
    { token: 'A-11', name: 'Farida Parvin', ageMeta: '44y, F' },
    { token: 'A-10', name: 'Imran Khan', ageMeta: '39y, M' },
    { token: 'A-09', name: 'Salma Khatun', ageMeta: '55y, F' },
    { token: 'A-08', name: 'Rafiqul Islam', ageMeta: '67y, M' },
  ],
  nextTokenNumber: 19,
  paused: false,
};

export function paletteColor(index: number): { tint: string; textColor: string } {
  return PALETTE[index % PALETTE.length];
}

export function toQueueEntry(
  patient: QueuePatientRaw,
  status: QueueEntry['status'],
  index = 0,
): QueueEntry {
  const colors = paletteColor(index);
  return {
    id: patient.token,
    token: patient.token,
    name: patient.name,
    meta: `${patient.ageMeta} · ${patient.reason}${patient.waitMinutes ? ` · ${patient.waitMinutes} min` : ''}`,
    status,
    tint: status === 'in-progress' ? 'var(--color-primary)' : colors.tint,
    textColor: status === 'in-progress' ? '#fff' : colors.textColor,
  };
}

export function getQueueEntries(): QueueEntry[] {
  const entries: QueueEntry[] = [];
  if (queueState.current) {
    entries.push(toQueueEntry(queueState.current, 'in-progress', 0));
  }
  queueState.waiting.forEach((p, i) => {
    entries.push(toQueueEntry(p, 'waiting', i + 1));
  });
  queueState.completed.forEach((p) => {
    entries.push({
      id: p.token,
      token: p.token,
      name: p.name,
      meta: p.ageMeta,
      status: 'completed',
      tint: 'var(--tint-success)',
      textColor: '#15803D',
    });
  });
  return entries;
}

export function getQueueStats() {
  return {
    inConsultation: queueState.current ? 1 : 0,
    waiting: queueState.waiting.length,
    completed: queueState.completed.length,
    arrived: queueState.arrived.length,
    avgWaitMinutes: 14,
  };
}

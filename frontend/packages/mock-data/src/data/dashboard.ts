import type { KpiItem } from '@connected-care/types';

export interface DashboardQueueRow {
  token: string;
  name: string;
  ageMeta: string;
  meta: string;
  status: 'in-progress' | 'waiting';
  checkedInAt?: string;
  waitMinutes?: number;
}

export interface DashboardReport {
  patientName: string;
  initials: string;
  description: string;
  timeAgo: string;
  avatarColors: [string, string];
}

export interface DashboardFollowUp {
  patientName: string;
  age: number;
  reason: string;
  dueDate: string;
  initials: string;
  avatarColors: [string, string];
}

export interface DiagnosisStat {
  label: string;
  count: number;
  widthPercent: number;
  color: string;
}

export interface DoctorDashboard {
  greeting: string;
  subtitle: string;
  kpis: KpiItem[];
  queuePreview: DashboardQueueRow[];
  weeklyPatientBars: number[];
  weeklyPatientTotal: number;
  diagnosisStats: DiagnosisStat[];
  newReports: DashboardReport[];
  overdueFollowUps: DashboardFollowUp[];
}

export const doctorDashboard: DoctorDashboard = {
  greeting: 'Good morning, Dr. Ahmed',
  subtitle: 'Saturday, 31 May 2026 · Popular Diagnostics, Dhanmondi Chamber · শুভ সকাল',
  kpis: [
    {
      value: 24,
      label: "Today's appointments",
      trend: '▲ 6 vs yesterday',
      trendUp: true,
      iconBg: 'var(--tint-blue)',
      iconColor: '#2563A8',
    },
    {
      value: 7,
      label: 'Waiting in queue',
      trend: 'Avg wait ~14 min',
      iconBg: 'var(--tint-yellow)',
      iconColor: '#8A7515',
    },
    {
      value: 11,
      label: 'Completed today',
      trend: 'On track for 24',
      trendUp: true,
      iconBg: 'var(--tint-success)',
      iconColor: '#15803D',
    },
    {
      value: 4,
      label: 'Overdue follow-ups',
      trend: 'Needs attention',
      trendUp: false,
      iconBg: 'var(--tint-orange)',
      iconColor: '#C2410C',
    },
  ],
  queuePreview: [
    {
      token: 'A-12',
      name: 'Md. Shahidul Islam',
      ageMeta: '52y, M',
      meta: 'Follow-up · Hypertension · Checked in 10:42',
      status: 'in-progress',
      checkedInAt: '10:42',
    },
    {
      token: 'A-13',
      name: 'Rokeya Begum',
      ageMeta: '61y, F',
      meta: 'New visit · Chest pain · Waiting 8 min',
      status: 'waiting',
      waitMinutes: 8,
    },
    {
      token: 'A-14',
      name: 'Tanvir Hasan',
      ageMeta: '34y, M',
      meta: 'Report review · Lipid profile · Waiting 12 min',
      status: 'waiting',
      waitMinutes: 12,
    },
    {
      token: 'A-15',
      name: 'Nasrin Akter',
      ageMeta: '29y, F',
      meta: 'New visit · Palpitation · Waiting 15 min',
      status: 'waiting',
      waitMinutes: 15,
    },
  ],
  weeklyPatientBars: [55, 72, 48, 84, 66, 96, 30],
  weeklyPatientTotal: 142,
  diagnosisStats: [
    { label: 'Essential Hypertension', count: 88, widthPercent: 88, color: 'var(--color-primary)' },
    { label: 'Type 2 Diabetes Mellitus', count: 61, widthPercent: 64, color: 'var(--color-blue)' },
    { label: 'Ischemic Heart Disease', count: 43, widthPercent: 45, color: 'var(--color-mint)' },
    { label: 'Dyslipidemia', count: 31, widthPercent: 33, color: 'var(--color-yellow)' },
    { label: 'Atrial Fibrillation', count: 19, widthPercent: 20, color: 'var(--color-pink)' },
  ],
  newReports: [
    {
      patientName: 'Md. Shahidul Islam',
      initials: 'SI',
      description: 'ECG + Troponin I · uploaded by Assistant',
      timeAgo: '18m ago',
      avatarColors: ['var(--tint-blue)', '#2563A8'],
    },
    {
      patientName: 'Tanvir Hasan',
      initials: 'TH',
      description: 'Lipid Profile · Popular Diagnostics',
      timeAgo: '1h ago',
      avatarColors: ['var(--tint-mint)', '#3F7A68'],
    },
    {
      patientName: 'Rokeya Begum',
      initials: 'RB',
      description: 'Chest X-ray PA view · Ibn Sina',
      timeAgo: '2h ago',
      avatarColors: ['var(--tint-pink)', '#8a3556'],
    },
  ],
  overdueFollowUps: [
    {
      patientName: 'Abdul Karim',
      age: 68,
      reason: 'Post-MI review',
      dueDate: '24 May',
      initials: 'AK',
      avatarColors: ['var(--tint-orange)', '#C2410C'],
    },
    {
      patientName: 'Momtaz Begum',
      age: 57,
      reason: 'BP check',
      dueDate: '26 May',
      initials: 'MB',
      avatarColors: ['var(--tint-orange)', '#C2410C'],
    },
    {
      patientName: 'Rafiqul Islam',
      age: 67,
      reason: 'AF review',
      dueDate: '28 May',
      initials: 'RI',
      avatarColors: ['var(--tint-orange)', '#C2410C'],
    },
    {
      patientName: 'Salma Khatun',
      age: 55,
      reason: 'Diabetes review',
      dueDate: '29 May',
      initials: 'SK',
      avatarColors: ['var(--tint-orange)', '#C2410C'],
    },
  ],
};

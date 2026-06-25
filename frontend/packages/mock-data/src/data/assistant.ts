import type { KpiItem } from '@connected-care/types';

export interface AssistantTask {
  id: string;
  title: string;
  meta: string;
  actionLabel: string;
  href: string;
  iconBg: string;
  iconColor: string;
}

export interface AssistantScheduleItem {
  time: string;
  name: string;
  meta: string;
  status: 'arrived' | 'confirmed' | 'pending';
}

export interface AssistantDashboard {
  greeting: string;
  subtitle: string;
  assistantName: string;
  doctorName: string;
  chamberName: string;
  kpis: KpiItem[];
  tasks: AssistantTask[];
  schedule: AssistantScheduleItem[];
}

export const assistantDashboard: AssistantDashboard = {
  greeting: 'Good morning, Rahim',
  subtitle: 'Saturday, 31 May 2026 · Reception desk for Dr. Rezaul Ahmed · Dhanmondi Chamber',
  assistantName: 'Md. Rahim Uddin',
  doctorName: 'Dr. Rezaul Ahmed',
  chamberName: 'Dhanmondi Chamber',
  kpis: [
    {
      value: 9,
      label: 'Registered today',
      trend: '▲ 3 walk-ins',
      trendUp: true,
      iconBg: 'var(--tint-mint)',
      iconColor: '#3F7A68',
    },
    {
      value: 7,
      label: 'Waiting in queue',
      trend: 'Next token A-19',
      iconBg: 'var(--tint-yellow)',
      iconColor: '#8A7515',
    },
    {
      value: 3,
      label: 'Requests to confirm',
      trend: 'Needs action',
      trendUp: false,
      iconBg: 'var(--tint-blue)',
      iconColor: '#2563A8',
    },
    {
      value: 5,
      label: 'Reports to upload',
      trend: '2 patients waiting',
      trendUp: false,
      iconBg: 'var(--tint-pink)',
      iconColor: '#8a3556',
    },
  ],
  tasks: [
    {
      id: 'task-1',
      title: 'Confirm 3 appointment requests',
      meta: 'Shirin Sultana, Farhana Yasmin, Rafiq Kamal',
      actionLabel: 'Review',
      href: '/desk/appointments',
      iconBg: 'var(--tint-blue)',
      iconColor: '#2563A8',
    },
    {
      id: 'task-2',
      title: 'Upload ECG + Troponin for Md. Shahidul Islam',
      meta: 'Token A-12 · patient in consultation now',
      actionLabel: 'Upload',
      href: '/desk/upload',
      iconBg: 'var(--tint-pink)',
      iconColor: '#8a3556',
    },
    {
      id: 'task-3',
      title: 'Check in Tanvir Hasan (arrived)',
      meta: 'Has appointment 10:00 · assign token',
      actionLabel: 'Check in',
      href: '/desk/queue',
      iconBg: 'var(--tint-yellow)',
      iconColor: '#8A7515',
    },
    {
      id: 'task-4',
      title: 'New walk-in at desk',
      meta: 'No record found — register as new patient',
      actionLabel: 'Register',
      href: '/desk/register',
      iconBg: 'var(--tint-mint)',
      iconColor: '#3F7A68',
    },
  ],
  schedule: [
    { time: '10:00', name: 'Tanvir Hasan', meta: 'Report review', status: 'arrived' },
    { time: '11:30', name: 'Farhana Yasmin', meta: 'New · Echo review', status: 'confirmed' },
    { time: '11:50', name: 'Abdul Karim', meta: 'Follow-up · Post-MI', status: 'confirmed' },
    { time: '12:15', name: 'Shirin Sultana', meta: 'New · Hypertension', status: 'pending' },
    { time: '12:40', name: 'Jahangir Alam', meta: 'Report · Stress test', status: 'confirmed' },
  ],
};

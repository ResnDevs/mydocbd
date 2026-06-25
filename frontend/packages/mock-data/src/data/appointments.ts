import type { Appointment } from '@connected-care/types';

export interface PendingAppointmentRequest {
  id: string;
  name: string;
  ageMeta: string;
  source: string;
  requestedAt: string;
  reason: string;
  slot: string;
  initials: string;
  avatarColors: [string, string];
}

export interface CalendarEvent {
  dayIndex: number;
  startHour: number;
  durationHours: number;
  time: string;
  name: string;
  type: 'approved' | 'pending' | 'checkin' | 'new' | 'video';
}

/** Today's and upcoming appointments for Dr. Ahmed's chamber. */
export const appointments: Appointment[] = [
  {
    id: 'appt-1',
    time: '10:00',
    name: 'Tanvir Hasan',
    meta: 'Report review · Lipid profile',
    type: 'in-person',
    status: 'confirmed',
  },
  {
    id: 'appt-2',
    time: '11:30',
    name: 'Farhana Yasmin',
    meta: 'New patient · Echo review',
    type: 'in-person',
    status: 'confirmed',
  },
  {
    id: 'appt-3',
    time: '11:50',
    name: 'Abdul Karim',
    meta: 'Follow-up · Post-MI',
    type: 'in-person',
    status: 'confirmed',
  },
  {
    id: 'appt-4',
    time: '12:15',
    name: 'Shirin Sultana',
    meta: 'New · Hypertension',
    type: 'in-person',
    status: 'pending',
  },
  {
    id: 'appt-5',
    time: '12:40',
    name: 'Jahangir Alam',
    meta: 'Report · Stress test',
    type: 'in-person',
    status: 'confirmed',
  },
  {
    id: 'appt-6',
    time: '13:00',
    name: 'Jahangir Alam',
    meta: 'Follow-up · IHD',
    type: 'in-person',
    status: 'confirmed',
  },
  {
    id: 'appt-7',
    time: '10:30',
    name: 'Salma Khatun (video)',
    meta: 'Follow-up · Diabetes',
    type: 'video',
    status: 'confirmed',
  },
  {
    id: 'appt-8',
    time: '12:30',
    name: 'Imran Khan (video)',
    meta: 'Report review',
    type: 'video',
    status: 'confirmed',
  },
];

export const pendingRequests: PendingAppointmentRequest[] = [
  {
    id: 'req-1',
    name: 'Shirin Sultana',
    ageMeta: '47y, F',
    source: 'requested via app',
    requestedAt: '2h ago',
    reason: '"BP onek beshi, matha ghorano." — Sat 31 May, 12:15',
    slot: '12:15',
    initials: 'SS',
    avatarColors: ['var(--tint-pink)', '#8a3556'],
  },
  {
    id: 'req-2',
    name: 'Farhana Yasmin',
    ageMeta: '41y, F',
    source: 'created by reception',
    requestedAt: '3h ago',
    reason: 'Echo review · new patient — Sat 31 May, 11:30',
    slot: '11:30',
    initials: 'FY',
    avatarColors: ['var(--tint-blue)', '#2563A8'],
  },
  {
    id: 'req-3',
    name: 'Rafiq Kamal',
    ageMeta: '53y, M',
    source: 'requested via app',
    requestedAt: '5h ago',
    reason: 'Follow-up, chest discomfort — Sun 01 Jun, 10:00',
    slot: '10:00',
    initials: 'RK',
    avatarColors: ['var(--tint-mint)', '#3F7A68'],
  },
];

/** Week calendar events from appointments.html prototype. */
export const calendarEvents: CalendarEvent[] = [
  { dayIndex: 0, startHour: 0, durationHours: 1, time: '09:00', name: 'Imran Khan', type: 'approved' },
  { dayIndex: 0, startHour: 1.5, durationHours: 1, time: '10:30', name: 'Salma Khatun', type: 'approved' },
  { dayIndex: 0, startHour: 3, durationHours: 1, time: '12:00', name: 'Aminul Haque', type: 'new' },
  { dayIndex: 1, startHour: 0.5, durationHours: 1, time: '09:30', name: 'Rafiqul Islam', type: 'approved' },
  { dayIndex: 1, startHour: 2, durationHours: 1, time: '11:00', name: 'Nargis Akter', type: 'pending' },
  { dayIndex: 2, startHour: 1, durationHours: 1, time: '10:00', name: 'Tanvir Hasan', type: 'approved' },
  { dayIndex: 2, startHour: 2.5, durationHours: 1, time: '11:30', name: 'Momtaz Begum', type: 'new' },
  { dayIndex: 2, startHour: 4, durationHours: 1, time: '13:00', name: 'Jahangir Alam', type: 'approved' },
  { dayIndex: 3, startHour: 0, durationHours: 1, time: '09:00', name: 'Sumaiya Islam', type: 'approved' },
  { dayIndex: 3, startHour: 3, durationHours: 1.5, time: '12:00', name: 'Abdul Karim', type: 'pending' },
  { dayIndex: 4, startHour: 0.5, durationHours: 1, time: '09:30', name: 'Md. Shahidul Islam', type: 'checkin' },
  { dayIndex: 4, startHour: 2, durationHours: 1, time: '11:00', name: 'Farhana Yasmin', type: 'pending' },
  { dayIndex: 4, startHour: 3, durationHours: 1, time: '12:00', name: 'Shirin Sultana', type: 'pending' },
  { dayIndex: 4, startHour: 4, durationHours: 1, time: '13:00', name: 'Jahangir Alam', type: 'approved' },
  { dayIndex: 5, startHour: 1, durationHours: 1, time: '10:00', name: 'Rafiq Kamal', type: 'pending' },
  { dayIndex: 5, startHour: 2.5, durationHours: 1, time: '11:30', name: 'Nasrin Akter', type: 'new' },
  { dayIndex: 3, startHour: 1.5, durationHours: 1, time: '10:30', name: 'Salma Khatun (video)', type: 'video' },
  { dayIndex: 1, startHour: 3.5, durationHours: 1, time: '12:30', name: 'Imran Khan (video)', type: 'video' },
];

export const appointmentsThisWeek = 24;

export function approveRequest(id: string): void {
  const idx = pendingRequests.findIndex((r) => r.id === id);
  if (idx >= 0) pendingRequests.splice(idx, 1);
}

export function declineRequest(id: string): void {
  const idx = pendingRequests.findIndex((r) => r.id === id);
  if (idx >= 0) pendingRequests.splice(idx, 1);
}

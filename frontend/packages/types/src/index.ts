export type PortalRole = 'doctor' | 'assistant' | 'admin' | 'patient' | 'backend' | 'org' | 'lab';

export interface Patient {
  id: string;
  name: string;
  nameBn?: string;
  init: string;
  age: number;
  sex: string;
  blood: string;
  phone: string;
}

export interface QueueEntry {
  id: string;
  token: string;
  name: string;
  meta: string;
  status: 'waiting' | 'in-progress' | 'completed' | 'skipped';
  tint: string;
  textColor: string;
}

export interface Notification {
  id: string;
  cat: 'report' | 'appt' | 'followup' | 'billing' | 'system' | 'rx' | 'vital' | 'scan';
  text: string;
  meta: string;
  unread: boolean;
  href: string;
}

export interface NavItem {
  sec?: string;
  id?: string;
  label?: string;
  icon?: string;
  href?: string;
  badge?: string;
}

export interface Drug {
  id: string;
  name: string;
  generic: string;
  strength: string;
  form: string;
  manufacturer: string;
  favorite?: boolean;
}

export interface PrescriptionMedicine {
  name: string;
  generic: string;
  dose: string;
  timing: string;
  duration: string;
}

export interface HistoryEvent {
  id: string;
  type: string;
  cat: string;
  date: string;
  mon: string;
  monFull: string;
  year: string;
  doc: string;
  icon: string;
  color: [string, string];
  summary: string;
  dx?: string;
  meds?: string[][];
  advice?: string[];
  clinicalNote?: string;
  investigations?: string[];
  /** C/C, as written on the prescription. */
  chiefComplaints?: string[];
  /** Come back after this many days. */
  followUpDays?: number | null;
  follow?: string;
  attach?: Array<{ n: string; m: string; kind: string; findings: string }>;
  status?: [string, string];
  unverified?: boolean;
}

export interface Appointment {
  id: string;
  time: string;
  name: string;
  meta: string;
  type: 'in-person' | 'video';
  status: 'confirmed' | 'pending' | 'declined';
}

export interface KpiItem {
  value: string | number;
  label: string;
  trend?: string;
  trendUp?: boolean;
  iconBg: string;
  iconColor: string;
}

export * from './relationships';
export * from './clinical';

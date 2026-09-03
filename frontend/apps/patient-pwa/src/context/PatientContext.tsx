import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { patientFetch, isPatientSession } from '../lib/api';

export interface PatientProfile {
  id: string;
  name: string;
  nameBn?: string;
  init: string;
  age: number;
  sex: string;
  blood: string;
  phone: string;
  district?: string | null;
  area?: string | null;
  isBloodDonor?: boolean;
  lastDonationAt?: string | null;
  donationCount?: number;
  conditions?: string[];
  allergies?: string[];
  avatarUrl?: string | null;
}

export interface PatientAlert {
  id: string;
  ic: string;
  title: string;
  detail: string;
  time: string;
  color: [string, string];
  href?: string | null;
}

export interface ClinicMessage {
  id: string;
  body: string;
  senderName: string;
  senderRole: string;
  at: string;
  mine: boolean;
}

export interface PatientNotificationPrefs {
  smsAppointments: boolean;
  smsPrescriptions: boolean;
  smsReminders: boolean;
  emailAlerts: boolean;
}

export interface HistoryItem {
  id: string;
  cat: string;
  date: string;
  summary: string;
  shareUrl: string | null;
  shareToken: string | null;
}

export interface PatientPrescription {
  id: string;
  dx: string | null;
  advice: string[];
  clinicalNote?: string | null;
  doctorName: string;
  issuedAt: string | null;
  shareToken: string | null;
  lines: Array<{ name: string; generic?: string | null; dose: string; timing: string; duration: string }>;
}

export interface PatientProblem {
  id: string;
  diagnosis: string;
  source: 'condition' | 'prescription' | 'visit';
  date: string | null;
  doctorName: string | null;
  active: boolean;
}

export interface PatientReport {
  id: string;
  type: string;
  labSource?: string | null;
  createdAt: string;
  url: string;
}

export interface PatientAppointment {
  id: string;
  slotAt: string;
  chamber: string;
  status: string;
  type?: 'video' | 'in-person';
  joinUrl?: string | null;
  teleconsultProvider?: 'daily' | 'jitsi' | null;
  forFamilyName?: string | null;
  forFamilyRelation?: string | null;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  age?: number;
  phone?: string;
  isEmergency?: boolean;
}

export type PatientQueueStatus = {
  inQueue: boolean;
  token?: string;
  status?: 'waiting' | 'with_doctor';
  chamber?: string;
  position?: number;
  ahead?: number;
  etaMinutes?: number;
  etaLabel?: string;
};

export interface BookableDoctor {
  id: string;
  name: string;
  init: string;
  spec: string;
  chamber: string;
  chamberId?: string;
  fee: string;
}

interface PatientContextValue {
  profile: PatientProfile | null;
  history: HistoryItem[];
  prescriptions: PatientPrescription[];
  problems: PatientProblem[];
  reports: PatientReport[];
  appointments: PatientAppointment[];
  doctors: BookableDoctor[];
  alerts: PatientAlert[];
  messages: ClinicMessage[];
  familyMembers: FamilyMember[];
  notificationPrefs: PatientNotificationPrefs | null;
  queueStatus: PatientQueueStatus | null;
  loading: boolean;
  refresh: () => void;
  sendMessage: (body: string) => Promise<void>;
  addFamilyMember: (body: { name: string; relation: string; age?: number; phone?: string; isEmergency?: boolean }) => Promise<void>;
  removeFamilyMember: (id: string) => Promise<void>;
  requestAppointment: (body: {
    doctorId: string;
    chamberId?: string;
    reason?: string;
    initialDiagnosis?: string;
    preferredSlot?: string;
    source?: string;
    forFamilyName?: string;
    forFamilyRelation?: string;
  }) => Promise<void>;
  bookSlot: (body: {
    slotId: string;
    reason?: string;
    initialDiagnosis?: string;
    forFamilyName?: string;
    forFamilyRelation?: string;
  }) => Promise<void>;
  bookTime: (body: {
    doctorId: string;
    chamberId: string;
    startsAt: string;
    reason?: string;
    initialDiagnosis?: string;
    forFamilyName?: string;
    forFamilyRelation?: string;
  }) => Promise<void>;
  updateNotificationPrefs: (prefs: Partial<PatientNotificationPrefs>) => Promise<void>;
  cancelAppointment: (id: string) => Promise<void>;
  rescheduleAppointment: (id: string, preferredSlot?: string, reason?: string) => Promise<void>;
}

const PatientContext = createContext<PatientContextValue | null>(null);

import { API_BASE } from '../lib/api-config';

function token() {
  try {
    const raw = localStorage.getItem('cc_session');
    if (raw) return (JSON.parse(raw) as { accessToken: string }).accessToken;
  } catch {
    /* ignore */
  }
  return localStorage.getItem('cc_token');
}

export function PatientProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [prescriptions, setPrescriptions] = useState<PatientPrescription[]>([]);
  const [problems, setProblems] = useState<PatientProblem[]>([]);
  const [reports, setReports] = useState<PatientReport[]>([]);
  const [appointments, setAppointments] = useState<PatientAppointment[]>([]);
  const [doctors, setDoctors] = useState<BookableDoctor[]>([]);
  const [alerts, setAlerts] = useState<PatientAlert[]>([]);
  const [messages, setMessages] = useState<ClinicMessage[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [notificationPrefs, setNotificationPrefs] = useState<PatientNotificationPrefs | null>(null);
  const [queueStatus, setQueueStatus] = useState<PatientQueueStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    Promise.all([
      patientFetch<PatientProfile>('/me').catch(() => null),
      patientFetch<HistoryItem[]>('/me/history').catch(() => []),
      patientFetch<PatientPrescription[]>('/me/prescriptions').catch(() => []),
      patientFetch<PatientProblem[]>('/me/problems').catch(() => []),
      patientFetch<PatientReport[]>('/me/reports').catch(() => []),
      patientFetch<PatientAppointment[]>('/me/appointments').catch(() => []),
      patientFetch<BookableDoctor[]>('/me/doctors').catch(() => []),
      patientFetch<PatientAlert[]>('/me/alerts').catch(() => []),
      patientFetch<PatientNotificationPrefs>('/me/notification-prefs').catch(() => null),
      patientFetch<ClinicMessage[]>('/me/messages').catch(() => []),
      patientFetch<FamilyMember[]>('/me/family').catch(() => []),
      patientFetch<PatientQueueStatus>('/me/queue').catch(() => ({ inQueue: false })),
    ])
      .then(([p, h, rx, prob, reps, a, d, al, prefs, msgs, family, queue]) => {
        setProfile(p);
        setHistory(h);
        setPrescriptions(rx);
        setProblems(prob);
        setReports(reps);
        setAppointments(a);
        setDoctors(d);
        setAlerts(al);
        setNotificationPrefs(prefs);
        setMessages(msgs);
        setFamilyMembers(family);
        setQueueStatus(queue);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!isPatientSession()) {
      setLoading(false);
      return;
    }
    load();
    void import('../lib/push').then(({ registerAllPatientPush }) => registerAllPatientPush().catch(() => undefined));
  }, []);

  const requestAppointment = async (body: {
    doctorId: string;
    chamberId?: string;
    reason?: string;
    initialDiagnosis?: string;
    preferredSlot?: string;
    source?: string;
    forFamilyName?: string;
    forFamilyRelation?: string;
  }) => {
    await patientFetch('/me/appointments/request', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    load();
  };

  /** Instantly book a published slot (no staff approval). */
  const bookSlot = async (body: {
    slotId: string;
    reason?: string;
    initialDiagnosis?: string;
    forFamilyName?: string;
    forFamilyRelation?: string;
  }) => {
    await patientFetch('/me/appointments/book-slot', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    load();
  };

  /** Book a computed availability time (from a doctor's calendar). */
  const bookTime = async (body: {
    doctorId: string;
    chamberId: string;
    startsAt: string;
    reason?: string;
    initialDiagnosis?: string;
    forFamilyName?: string;
    forFamilyRelation?: string;
  }) => {
    await patientFetch('/me/appointments/book-time', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    load();
  };

  const sendMessage = async (body: string) => {
    await patientFetch('/me/messages', { method: 'POST', body: JSON.stringify({ body }) });
    load();
  };

  const addFamilyMember = async (body: { name: string; relation: string; age?: number; phone?: string; isEmergency?: boolean }) => {
    await patientFetch('/me/family', { method: 'POST', body: JSON.stringify(body) });
    load();
  };

  const removeFamilyMember = async (id: string) => {
    await patientFetch(`/me/family/${id}`, { method: 'DELETE' });
    load();
  };

  const cancelAppointment = async (id: string) => {
    await patientFetch(`/me/appointments/${id}/cancel`, { method: 'POST' });
    load();
  };

  const rescheduleAppointment = async (id: string, preferredSlot?: string, reason?: string) => {
    await patientFetch(`/me/appointments/${id}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ preferredSlot, reason }),
    });
    load();
  };

  const updateNotificationPrefs = async (prefs: Partial<PatientNotificationPrefs>) => {
    const next = await patientFetch<PatientNotificationPrefs>('/me/notification-prefs', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    });
    setNotificationPrefs(next);
  };

  return (
    <PatientContext.Provider
      value={{
        profile,
        history,
        prescriptions,
        problems,
        reports,
        appointments,
        doctors,
        alerts,
        messages,
        familyMembers,
        notificationPrefs,
        queueStatus,
        loading,
        refresh: load,
        requestAppointment,
        bookSlot,
        bookTime,
        sendMessage,
        addFamilyMember,
        removeFamilyMember,
        updateNotificationPrefs,
        cancelAppointment,
        rescheduleAppointment,
      }}
    >
      {children}
    </PatientContext.Provider>
  );
}

export function usePatient() {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error('usePatient must be used within PatientProvider');
  return ctx;
}

export function useOptionalPatient() {
  return useContext(PatientContext);
}

export async function uploadPatientReport(patientId: string, file: File, type = 'report') {
  const form = new FormData();
  form.append('file', file);
  form.append('type', type);
  const headers = new Headers();
  const t = token();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  const res = await fetch(`${API_BASE}/patients/${patientId}/reports`, { method: 'POST', headers, body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: { message?: string } }).error?.message ?? 'Upload failed');
  }
  return res.json();
}

export async function uploadPatientAvatar(file: File) {
  const form = new FormData();
  form.append('file', file);
  const headers = new Headers();
  const t = token();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  const res = await fetch(`${API_BASE}/me/avatar`, { method: 'POST', headers, body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: { message?: string } }).error?.message ?? 'Upload failed');
  }
  return res.json() as Promise<{ avatarUrl: string }>;
}

export async function fetchPatientAvatarBlob(avatarUrl: string): Promise<string | null> {
  const t = token();
  const res = await fetch(avatarUrl, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

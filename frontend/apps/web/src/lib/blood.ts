import { apiFetch } from './api';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const BLOOD_URGENCIES = ['low', 'normal', 'high', 'critical'] as const;
export const BLOOD_REQUEST_STATUSES = ['pending', 'approved', 'fulfilled', 'cancelled'] as const;

export const BLOOD_URGENCY_LABELS: Record<string, string> = {
  low: 'Low — can wait a few hours',
  normal: 'Normal — needed today',
  high: 'High — needed within hours',
  critical: 'Critical — immediate',
};

export const BLOOD_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending review',
  approved: 'In progress',
  fulfilled: 'Fulfilled',
  cancelled: 'Closed',
};

const BD_MOBILE = /^01[0-9]{9}$/;

export function validateBdMobile(mobile: string): string | undefined {
  const v = mobile.replace(/\s/g, '');
  if (!v) return 'Mobile number is required';
  if (!BD_MOBILE.test(v)) return 'Enter a valid Bangladesh mobile (01XXXXXXXXX)';
  return undefined;
}

export function validateKnockUsForm(form: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (String(form.patientName ?? '').trim().length < 2) errors.patientName = 'errors.patientName';
  if (String(form.contactPerson ?? '').trim().length < 2) errors.contactPerson = 'errors.contactPerson';
  const mobileErr = validateBdMobile(String(form.mobile ?? ''));
  if (mobileErr === 'Mobile number is required') errors.mobile = 'errors.mobileRequired';
  else if (mobileErr) errors.mobile = 'errors.mobileInvalid';
  if (!BLOOD_GROUPS.includes(String(form.bloodGroup) as BloodGroup)) errors.bloodGroup = 'errors.bloodGroup';
  const bags = Number(form.bagsNeeded);
  if (!Number.isFinite(bags) || bags < 1 || bags > 20) errors.bagsNeeded = 'errors.bagsNeeded';
  if (String(form.hospitalName ?? '').trim().length < 2) errors.hospitalName = 'errors.hospitalName';
  if (String(form.reason ?? '').trim().length < 3) errors.reason = 'errors.reason';
  const email = String(form.requesterEmail ?? '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.requesterEmail = 'errors.requesterEmail';
  return errors;
}

export function validateContactForm(form: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (String(form.name ?? '').trim().length < 2) errors.name = 'errors.name';
  const mobileErr = validateBdMobile(String(form.mobile ?? ''));
  if (mobileErr === 'Mobile number is required') errors.mobile = 'errors.mobileRequired';
  else if (mobileErr) errors.mobile = 'errors.mobileInvalid';
  if (String(form.subject ?? '').trim().length < 2) errors.subject = 'errors.subject';
  if (String(form.message ?? '').trim().length < 5) errors.message = 'errors.message';
  const email = String(form.email ?? '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'errors.email';
  return errors;
}

export type BloodDonor = {
  id: string;
  name: string;
  username?: string | null;
  mobile: string;
  bloodGroup: string;
  address?: string | null;
  area?: string | null;
  district?: string | null;
  division?: string | null;
  gender?: string | null;
  lastDonationAt?: string | null;
  donationCount?: number;
  availability: string;
  active: boolean;
  registeredAt: string;
};

export type BloodRequest = {
  id: string;
  patientName: string;
  contactPerson: string;
  mobile: string;
  bloodGroup: string;
  bagsNeeded: number;
  hospitalName: string;
  hospitalAddress?: string | null;
  reason: string;
  urgency: string;
  notes?: string | null;
  status: string;
  createdAt: string;
};

export type BloodContact = {
  id: string;
  name: string;
  mobile: string;
  email?: string | null;
  subject: string;
  message: string;
  createdAt: string;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
};

type SearchParams = Record<string, string | number | undefined>;

function qs(params: SearchParams) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export function searchBloodDonors(params: SearchParams = {}) {
  return apiFetch<Paginated<BloodDonor>>(`/blood/donors/search${qs(params)}`);
}

export function submitBloodRequest(body: Record<string, unknown>) {
  return apiFetch<{ id: string; status: string }>('/blood/requests', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function submitBloodContact(body: Record<string, unknown>) {
  return apiFetch<{ id: string }>('/blood/contact', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export type BloodStats = {
  donorCount: number;
  availableCount: number;
  emergencyHotline: string;
};

export function fetchBloodStats(params: SearchParams = {}) {
  return apiFetch<BloodStats>(`/blood/stats${qs(params)}`);
}

export function registerPublicBloodDonor(body: Record<string, unknown>) {
  return apiFetch<{ id: string; status: string }>('/blood/donors/register', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function adminListDonors(params: SearchParams = {}) {
  return apiFetch<Paginated<BloodDonor>>(`/admin/blood/donors${qs(params)}`);
}

export function adminCreateDonor(body: Record<string, unknown>) {
  return apiFetch<BloodDonor>('/admin/blood/donors', { method: 'POST', body: JSON.stringify(body) });
}

export function adminUpdateDonor(id: string, body: Record<string, unknown>) {
  return apiFetch<BloodDonor>(`/admin/blood/donors/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export function adminDeactivateDonor(id: string) {
  return apiFetch<{ ok: boolean }>(`/admin/blood/donors/${id}`, { method: 'DELETE' });
}

export function adminListRequests(params: SearchParams = {}) {
  return apiFetch<Paginated<BloodRequest>>(`/admin/blood/requests${qs(params)}`);
}

export function adminUpdateRequest(id: string, status: string) {
  return apiFetch<BloodRequest>(`/admin/blood/requests/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function adminListContacts(params: SearchParams = {}) {
  return apiFetch<Paginated<BloodContact>>(`/admin/blood/contacts${qs(params)}`);
}

export function adminListEmailLogs(params: SearchParams = {}) {
  return apiFetch<Paginated<{ id: string; kind: string; toAddress: string; subject: string; status: string; createdAt: string }>>(
    `/admin/blood/email-logs${qs(params)}`,
  );
}

export function adminExportDonors(params: SearchParams = {}) {
  return apiFetch<{ csv: string; count: number }>(`/admin/blood/donors/export${qs(params)}`);
}

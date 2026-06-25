import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { Patient } from '@connected-care/types';
import type { Paginated } from '../../lib/pagination';
import { paginatedQuery } from '../../lib/pagination';

const CHAMBER_KEY = 'cc_backend_chamber_id';

export function useChamberId() {
  const { data: chambers } = useQuery({
    queryKey: ['chambers'],
    queryFn: () =>
      apiFetch<Array<{ id: string; name: string; city: string; address: string; schedule: string }>>('/chambers'),
  });
  const stored = localStorage.getItem(CHAMBER_KEY);
  const chamberId = stored && chambers?.some((c) => c.id === stored) ? stored : chambers?.[0]?.id;
  if (chamberId && chamberId !== stored) localStorage.setItem(CHAMBER_KEY, chamberId);
  return { chamberId, chambers: chambers ?? [] };
}

export function setChamberId(id: string) {
  localStorage.setItem(CHAMBER_KEY, id);
}

export function usePatients(page = 1, limit = 50) {
  return useQuery({
    queryKey: ['backend-patients', page, limit],
    queryFn: () => apiFetch<Paginated<Patient & { organizationName?: string; createdAt?: string }>>(`/platform/patients?${paginatedQuery(page, limit)}`),
  });
}

export function usePatient(id: string) {
  return useQuery({
    queryKey: ['backend-patient', id],
    queryFn: () => apiFetch<Patient & { conditions?: string[]; allergies?: string[]; vitals?: object }>(`/patients/${id}`),
    enabled: !!id,
  });
}

export type HistoryEvent = { id?: string; summary?: string; cat?: string; date?: string };

export function usePatientHistory(id: string) {
  return useQuery({
    queryKey: ['backend-history', id],
    queryFn: () => apiFetch<HistoryEvent[]>(`/patients/${id}/history`),
    enabled: !!id,
  });
}

export function useQueueState(chamberId?: string) {
  return useQuery({
    queryKey: ['backend-queue', chamberId],
    queryFn: () =>
      apiFetch<{
        paused: boolean;
        waiting: Array<{ id: string; token: string; name: string; meta: string; status: string }>;
        current: { token: string; name: string; meta: string } | null;
      }>(`/queue/state?chamberId=${chamberId}`),
    enabled: !!chamberId,
    refetchInterval: 5000,
  });
}

export function useAppointments(page = 1) {
  return useQuery({
    queryKey: ['backend-appointments', page],
    queryFn: () => apiFetch<Paginated<unknown>>(`/appointments?${paginatedQuery(page, 50)}`),
  });
}

export function useAppointmentRequests() {
  return useQuery({
    queryKey: ['backend-appt-requests'],
    queryFn: () => apiFetch<unknown[]>('/appointments/requests'),
  });
}

export function useDrugs(q = '') {
  const qs = q.length >= 2 ? `?q=${encodeURIComponent(q)}&limit=100` : '';
  return useQuery({
    queryKey: ['backend-drugs', q],
    queryFn: () => apiFetch<unknown[]>(`/drugs${qs}`),
  });
}

export function useStaff() {
  return useQuery({
    queryKey: ['backend-staff'],
    queryFn: () => apiFetch<unknown[]>('/admin/staff'),
  });
}

export function useAssistants() {
  return useQuery({
    queryKey: ['backend-assistants'],
    queryFn: () => apiFetch<unknown[]>('/assistants'),
  });
}

export function useAudit() {
  return useQuery({
    queryKey: ['backend-audit'],
    queryFn: () => apiFetch<unknown[]>('/audit?limit=50'),
  });
}

export function useAdminDashboard() {
  return useQuery({
    queryKey: ['backend-dashboard'],
    queryFn: () => apiFetch<{ kpis: unknown[]; revenueByBranch?: unknown[]; recentActivity?: unknown[] }>('/dashboard/admin'),
  });
}

export function useOrganization() {
  return useQuery({
    queryKey: ['backend-organization'],
    queryFn: () =>
      apiFetch<{
        id: string;
        slug: string;
        name: string;
        supportPhone: string | null;
        timezone: string;
        counts: { users: number; patients: number; chambers: number };
      }>('/admin/organization'),
  });
}

export function useDoctors() {
  return useQuery({
    queryKey: ['backend-doctors'],
    queryFn: () => apiFetch<unknown[]>('/admin/doctors'),
  });
}

export function usePrescriptions(page = 1) {
  return useQuery({
    queryKey: ['backend-prescriptions', page],
    queryFn: () => apiFetch<Paginated<unknown>>(`/platform/prescriptions?${paginatedQuery(page)}`),
  });
}

export function useReports(page = 1) {
  return useQuery({
    queryKey: ['backend-reports', page],
    queryFn: () => apiFetch<Paginated<unknown>>(`/platform/reports?${paginatedQuery(page)}`),
  });
}

export function useFeatureFlags() {
  return useQuery({
    queryKey: ['backend-feature-flags'],
    queryFn: () => apiFetch<{ flags: Record<string, boolean> }>('/admin/feature-flags'),
  });
}

export function useApiMap() {
  return useQuery({
    queryKey: ['backend-api-map'],
    queryFn: () => apiFetch<{ groups: Array<{ name: string; endpoints: string[] }> }>('/admin/api-map'),
  });
}

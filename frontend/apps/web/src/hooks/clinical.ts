import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import type { Patient } from '@connected-care/types';
import { getSession, sessionRole } from '../lib/session';
import type { Paginated } from '../lib/pagination';
import { paginatedQuery } from '../lib/pagination';

const CHAMBER_KEY = 'cc_chamber_id';
const CHAMBER_EVENT = 'cc-chamber-change';

/** Switch the active chamber globally — persists + notifies every useChamberId subscriber. */
export function setActiveChamberId(id: string) {
  localStorage.setItem(CHAMBER_KEY, id);
  window.dispatchEvent(new CustomEvent(CHAMBER_EVENT));
}

export function useChamberId() {
  const qc = useQueryClient();
  const { data: chambers = [] } = useQuery({
    queryKey: ['chambers'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          name: string;
          city: string;
          address?: string | null;
          logoUrl?: string | null;
          orgName?: string | null;
          orgKind?: string | null;
          orgLogoUrl?: string | null;
        }>
      >('/chambers'),
  });
  // Re-render when the active chamber changes anywhere (switcher dropdown).
  const [stored, setStored] = useState<string | null>(() => localStorage.getItem(CHAMBER_KEY));
  useEffect(() => {
    const onChange = () => setStored(localStorage.getItem(CHAMBER_KEY));
    window.addEventListener(CHAMBER_EVENT, onChange);
    return () => window.removeEventListener(CHAMBER_EVENT, onChange);
  }, []);

  const chamberId = stored && chambers.some((c) => c.id === stored) ? stored : chambers[0]?.id;
  if (chamberId && chamberId !== stored) localStorage.setItem(CHAMBER_KEY, chamberId);

  const setChamberId = (id: string) => {
    setActiveChamberId(id);
    setStored(id);
    // Refetch chamber-scoped data (queue, appointments, slots) for the new chamber.
    void qc.invalidateQueries({ queryKey: ['queue'] });
    void qc.invalidateQueries({ queryKey: ['appointments'] });
    void qc.invalidateQueries({ queryKey: ['appointment-slots'] });
  };

  const active = chambers.find((c) => c.id === chamberId);
  // The Rx letterhead follows the ACTIVE chamber: its own name + its own logo.
  // The organization logo is only a fallback when the chamber has no logo of its own,
  // so an org-member doctor still gets branding before uploading a chamber logo.
  return {
    chamberId,
    chambers,
    chamberName: active?.name,
    chamberLogoUrl: active?.logoUrl ?? null,
    setChamberId,
    letterheadName: active?.name,
    letterheadLogoUrl: active?.logoUrl ?? active?.orgLogoUrl ?? null,
    letterheadAddress: [active?.address, active?.city].filter(Boolean).join(', ') || active?.city || null,
  };
}

export function useAssistantChamberId() {
  const { data: context } = useQuery({
    queryKey: ['assistant-context'],
    // Assistant-only endpoint — gate by role so doctor/admin portals don't spam 403s.
    enabled: sessionRole() === 'assistant',
    queryFn: () =>
      apiFetch<{ doctorId: string; chamberId: string; permissions: string[] }>('/assistants/context'),
  });
  return {
    chamberId: context?.chamberId,
    doctorId: context?.doctorId,
    permissions: context?.permissions ?? [],
  };
}

export function usePatients(search = '', opts?: { page?: number; enabled?: boolean; limit?: number }) {
  const page = opts?.page ?? 1;
  const enabled = opts?.enabled ?? true;
  const limit = opts?.limit ?? 50;
  return useQuery({
    queryKey: ['patients', search, page, limit],
    queryFn: async (): Promise<Paginated<Patient>> => {
      if (search) {
        const items = await apiFetch<Patient[]>(
          `/patients/search?q=${encodeURIComponent(search)}&limit=${Math.min(limit, 100)}`,
        );
        return {
          items,
          total: items.length,
          limit: items.length,
          offset: 0,
          page: 1,
          totalPages: 1,
          hasMore: false,
        };
      }
      return apiFetch<Paginated<Patient>>(`/patients?${paginatedQuery(page, limit)}`);
    },
    enabled,
  });
}

export function usePatient(id: string) {
  return useQuery({
    queryKey: ['patient', id],
    queryFn: () =>
      apiFetch<Patient & { conditions?: string[]; allergies?: string[]; vitals?: object }>(`/patients/${id}`),
    enabled: !!id && id !== 'new',
  });
}

export type PatientFamilyMember = {
  id: string;
  name: string;
  relation: string;
  age?: number;
  phone?: string;
  isEmergency?: boolean;
};

export function usePatientFamily(patientId: string) {
  return useQuery({
    queryKey: ['patient-family', patientId],
    queryFn: () => apiFetch<PatientFamilyMember[]>(`/patients/${patientId}/family`),
    enabled: !!patientId && patientId !== 'new',
  });
}

export function usePatientHistory(id: string) {
  return useQuery({
    queryKey: ['patient-history', id],
    queryFn: () => apiFetch<unknown[]>(`/patients/${id}/history`),
    enabled: !!id,
  });
}

export function useVitalsHistory(patientId: string) {
  return useQuery({
    queryKey: ['vitals-history', patientId],
    queryFn: () =>
      apiFetch<{
        current: Record<string, unknown>;
        history: Array<{ at: string; recordedBy?: string; bp?: string; pulse?: number; weight?: number; glucose?: number; temp?: number; notes?: string }>;
      }>(`/patients/${patientId}/vitals/history`),
    enabled: !!patientId,
  });
}

export function usePatientMessages(patientId: string) {
  return useQuery({
    queryKey: ['patient-messages', patientId],
    queryFn: () =>
      apiFetch<Array<{ id: string; body: string; senderName: string; senderRole: string; at: string; mine: boolean }>>(
        `/patients/${patientId}/messages`,
      ),
    enabled: !!patientId,
    refetchInterval: 15000,
  });
}

export function useSendPatientMessage(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      apiFetch(`/patients/${patientId}/messages`, { method: 'POST', body: JSON.stringify({ body }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['patient-messages', patientId] }),
  });
}

export function usePatientReferrals(patientId: string) {
  return useQuery({
    queryKey: ['patient-referrals', patientId],
    queryFn: () =>
      apiFetch<Array<{ id: string; toSpecialist: string; toFacility?: string; reason: string; urgency: string; doctorName: string; createdAt: string }>>(
        `/patients/${patientId}/referrals`,
      ),
    enabled: !!patientId,
  });
}

export function useCreateReferral(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { toSpecialist: string; toFacility?: string; reason: string; notes?: string; urgency: string }) =>
      apiFetch(`/patients/${patientId}/referrals`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['patient-referrals', patientId] });
      void qc.invalidateQueries({ queryKey: ['patient-history', patientId] });
    },
  });
}

export function usePatientConsents(patientId: string) {
  return useQuery({
    queryKey: ['patient-consents', patientId],
    queryFn: () =>
      apiFetch<Array<{ id: string; consentType: string; version: string; agreed: boolean; recordedByName?: string; createdAt: string }>>(
        `/patients/${patientId}/consents`,
      ),
    enabled: !!patientId,
  });
}

export function useCreateConsent(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { consentType: string; version?: string; agreed: boolean }) =>
      apiFetch(`/patients/${patientId}/consents`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['patient-consents', patientId] }),
  });
}

export function usePatientCertificates(patientId: string) {
  return useQuery({
    queryKey: ['patient-certificates', patientId],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          certType: string;
          diagnosis: string | null;
          fromDate: string | null;
          toDate: string | null;
          days: number | null;
          remarks: string | null;
          doctorName: string;
          createdAt: string;
        }>
      >(`/patients/${patientId}/certificates`),
    enabled: !!patientId,
  });
}

export function useCreateCertificate(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      certType: string;
      diagnosis?: string;
      fromDate?: string;
      toDate?: string;
      days?: number;
      remarks?: string;
    }) => apiFetch(`/patients/${patientId}/certificates`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['patient-certificates', patientId] });
      void qc.invalidateQueries({ queryKey: ['patient-history', patientId] });
    },
  });
}

export function usePatientRecordShares(patientId: string) {
  return useQuery({
    queryKey: ['patient-record-shares', patientId],
    queryFn: () =>
      apiFetch<Array<{ id: string; shareCode: string; expiresAt: string; active: boolean; accessedByName?: string }>>(
        `/patients/${patientId}/record-shares`,
      ),
    enabled: !!patientId,
  });
}

export function useCreateRecordShare(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body?: { daysValid?: number }) =>
      apiFetch<{ shareCode: string }>(`/patients/${patientId}/record-shares`, { method: 'POST', body: JSON.stringify(body ?? {}) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['patient-record-shares', patientId] }),
  });
}

export function useRevokeRecordShare(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (shareId: string) => apiFetch(`/patients/${patientId}/record-shares/${shareId}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['patient-record-shares', patientId] }),
  });
}

export function useRecordVitals(patientId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { bp?: string; pulse?: number; weight?: number; glucose?: number; temp?: number; notes?: string }) =>
      apiFetch(`/patients/${patientId}/vitals`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['vitals-history', patientId] });
      void qc.invalidateQueries({ queryKey: ['patient', patientId] });
      void qc.invalidateQueries({ queryKey: ['patient-history', patientId] });
    },
  });
}

export function useQueueState(chamberIdOverride?: string) {
  const role = sessionRole();
  const { chamberId: doctorChamberId } = useChamberId();
  const { chamberId: assistantChamberId } = useAssistantChamberId();
  const defaultChamberId = role === 'assistant' ? assistantChamberId : doctorChamberId;
  const chamberId = chamberIdOverride ?? defaultChamberId;
  return useQuery({
    queryKey: ['queue-state', chamberId],
    queryFn: () =>
      apiFetch<{
        paused: boolean;
        waiting: Array<{ id: string; token: string; name: string; meta: string; status: string; patientId?: string; initialDiagnosis?: string | null }>;
        current: { id: string; token: string; name: string; meta: string; status: string; patientId?: string; initialDiagnosis?: string | null } | null;
      }>(`/queue/state?chamberId=${chamberId}`),
    enabled: !!chamberId,
    refetchInterval: 5000,
  });
}

export function useDoctorDashboard() {
  return useQuery({
    queryKey: ['doctor-dashboard'],
    staleTime: 15_000,
    refetchInterval: 20_000,
    queryFn: () =>
      apiFetch<{
        kpis: Array<{ value: string | number; label: string; iconBg: string; iconColor: string; trend?: string; trendUp?: boolean }>;
        stats?: { patients: number; unreadMessages: number; refillCount: number; vitalAlertCount: number };
        queuePreview: Array<{ token: string; name: string; meta: string; status: string; patientId?: string; initialDiagnosis?: string | null }>;
        current: { token: string; name: string; meta: string; patientId?: string; initialDiagnosis?: string | null } | null;
        todayAppointments?: Array<{ id: string; time: string; name: string; patientId: string; status: string; type: string }>;
        refills?: Array<{
          id: string;
          patientId: string;
          patientName: string;
          patientPhone: string;
          initials: string;
          prescriptionId?: string | null;
          note?: string | null;
          createdAt: string;
        }>;
        vitalAlerts?: Array<{ patientId: string; name: string; init: string; label: string; at: string }>;
        subscription?: {
          active: boolean;
          status: string;
          planName: string | null;
          renewsAt: string | null;
          note: string | null;
          source?: 'doctor' | 'clinic';
        };
      }>('/dashboard/doctor'),
  });
}

export function useAssistantDashboard() {
  return useQuery({
    queryKey: ['assistant-dashboard'],
    staleTime: 15_000,
    refetchInterval: 20_000,
    queryFn: () =>
      apiFetch<{
        kpis: Array<{ value: string | number; label: string; iconBg: string; iconColor: string; trend?: string; trendUp?: boolean }>;
        schedule: Array<{ time: string; name: string; meta: string; status: string }>;
        tasks: Array<{ id: string; title: string; meta: string; href: string; actionLabel: string; iconBg: string; iconColor: string }>;
      }>('/dashboard/assistant'),
  });
}

export function useAdminDashboard() {
  return useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiFetch<AdminDashboardData>('/dashboard/admin'),
  });
}

export function useAdminAnalytics() {
  return useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () =>
      apiFetch<{
        weeklyVolume: Array<{ label: string; patients: number; prescriptions: number }>;
      }>('/dashboard/admin/analytics'),
  });
}

export interface AdminDashboardData {
  title: string;
  subtitle: string;
  kpis: Array<{ value: string | number; label: string; trend?: string; trendUp?: boolean; iconBg: string; iconColor: string }>;
  revenueByBranch: Array<{ branch: string; amount: string; widthPercent: number; color: string }>;
  topDoctors: Array<{ name: string; initials: string; specialty: string; branch: string; patientCount: number; avatarGradient: string }>;
  recentActivity: Array<{ actor: string; action: string; timeAgo: string; iconBg: string; iconColor: string }>;
}

export function useStaff() {
  return useQuery({
    queryKey: ['admin-staff'],
    queryFn: () =>
      apiFetch<Array<{ id: string; name: string; phone?: string; email: string | null; role: string; grantedRoles?: string[]; branch: string; lastActive: string; active: boolean; avatarColors: string[] }>>(
        '/admin/staff',
      ),
  });
}

export function usePatchStaffUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: string; active?: boolean; name?: string; email?: string | null }) =>
      apiFetch(`/admin/users/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(payload.active !== undefined && { active: payload.active }),
          ...(payload.name !== undefined && { name: payload.name }),
          ...(payload.email !== undefined && { email: payload.email }),
        }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
  });
}

export function usePatchChamber() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: string; body: Record<string, string> }) =>
      apiFetch(`/admin/chambers/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload.body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-chambers'] });
      void qc.invalidateQueries({ queryKey: ['chambers'] });
    },
  });
}

export function useAdminDoctors() {
  return useQuery({
    queryKey: ['admin-doctors'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          userId?: string;
          name: string;
          phone: string;
          email: string;
          active: boolean;
          spec: string;
          bmdc?: string;
          chambers: Array<{ id: string; name: string; city: string }>;
          assistantCount: number;
        }>
      >('/admin/doctors'),
  });
}

export function useAdminChambers() {
  return useQuery({
    queryKey: ['admin-chambers'],
    queryFn: () =>
      apiFetch<Array<{ id: string; name: string; city: string; doctorId?: string | null }>>('/admin/chambers'),
  });
}

export function useCreateDoctor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      name: string;
      phone: string;
      email?: string;
      password: string;
      specialty: string;
      bmdc?: string;
    }) => apiFetch('/admin/doctors', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-doctors'] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });
}

export function useUpdateDoctor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: string; name?: string; spec?: string; bmdc?: string; active?: boolean }) =>
      apiFetch(`/admin/doctors/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: payload.name,
          spec: payload.spec,
          bmdc: payload.bmdc,
          active: payload.active,
        }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-doctors'] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });
}

export function useDeactivateDoctor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/doctors/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-doctors'] });
      void qc.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
  });
}

export function useInviteStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      body: Record<string, unknown>,
    ): Promise<{ inviteUrl?: string; id?: string; name?: string; phone?: string; role?: string; presetName?: string | null }> => {
      if (body.role === 'admin' || body.role === 'hospital_role') {
        return apiFetch('/admin/staff', {
          method: 'POST',
          body: JSON.stringify({
            name: body.name,
            phone: body.phone,
            email: body.email || undefined,
            password: body.password,
            role: body.role === 'hospital_role' ? (body.portalRole ?? 'assistant') : 'admin',
            presetSlug: body.role === 'hospital_role' ? body.presetSlug : undefined,
          }),
        });
      }
      return apiFetch('/admin/staff/invites', {
        method: 'POST',
        body: JSON.stringify({
          name: body.name,
          phone: body.phone,
          doctorId: body.doctorId,
          chamberIds: body.chamberIds,
          perms: body.perms,
        }),
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
  });
}

export function useAuditLog(limit = 30) {
  return useQuery({
    queryKey: ['audit-log', limit],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          at: string;
          actorName: string;
          actorRole: string;
          action: string;
          target: string;
          detail: string;
        }>
      >(`/audit?limit=${limit}`),
  });
}

export type DrugRecord = {
  id: string;
  name: string;
  generic: string;
  strength?: string;
  form?: string;
  manufacturer?: string;
  medicineType?: string | null;
  drugClass?: string | null;
  priceBdt?: number | null;
  favorite: boolean;
};

/**
 * The doctor's starred medicines. A specialist prescribes from roughly thirty
 * drugs, so these belong on the first screen rather than behind a search box —
 * see PrescriptionPage, where they render whenever the search field is empty.
 */
export function useFavoriteDrugs() {
  return useQuery({
    queryKey: ['drugs', 'favorites'],
    queryFn: () => apiFetch<DrugRecord[]>('/drugs/favorites'),
    staleTime: 5 * 60_000,
  });
}

export function useDrugs(q = '', drugClass = 'All', limit = 50) {
  const params = new URLSearchParams();
  if (q.length >= 2) {
    params.set('q', q);
    params.set('limit', String(limit));
  }
  if (drugClass && drugClass !== 'All') params.set('class', drugClass);
  const qs = params.toString();

  return useQuery({
    queryKey: ['drugs', q, drugClass, limit],
    queryFn: () => apiFetch<DrugRecord[]>(`/drugs${qs ? `?${qs}` : ''}`),
    enabled: q.length >= 2 || q.length === 0,
    staleTime: q.length >= 2 ? 30_000 : 0,
  });
}

export function useDrugClasses() {
  return useQuery({
    queryKey: ['drug-classes'],
    queryFn: () => apiFetch<string[]>('/drugs/classes'),
    staleTime: 60_000 * 10,
  });
}

export function useDrugStats() {
  return useQuery({
    queryKey: ['drug-stats'],
    queryFn: () =>
      apiFetch<{
        globalCatalog: number;
        orgFormulary: number;
        manufacturerCount: number;
        source: string;
      }>('/drugs/stats'),
  });
}

export async function toggleDrugFavorite(drugId: string, favorite: boolean) {
  await apiFetch(`/drugs/${drugId}/favorite`, { method: favorite ? 'DELETE' : 'POST' });
}

export function useDrugFavorites() {
  return useQuery({
    queryKey: ['drug-favorites'],
    queryFn: () => apiFetch<DrugRecord[]>('/drugs/favorites'),
  });
}

export function useDrugPrices() {
  return useQuery({
    queryKey: ['drug-prices'],
    queryFn: () => apiFetch<Record<string, number>>('/drugs/prices'),
    staleTime: 60_000 * 30,
  });
}

export function useAppointments() {
  return useQuery({
    queryKey: ['appointments'],
    queryFn: async () => {
      const res = await apiFetch<
        Paginated<{
          id: string;
          patientId: string;
          time: string;
          name: string;
          meta: string;
          initialDiagnosis?: string | null;
          type: string;
          status: string;
        }>
      >('/appointments?limit=500');
      return res.items;
    },
  });
}

export function useAppointmentRequests() {
  return useQuery({
    queryKey: ['appointment-requests'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          name: string;
          ageMeta: string;
          source: string;
          reason: string;
          initialDiagnosis?: string | null;
          slot?: string;
          initials: string;
          avatarColors: string[];
        }>
      >('/appointments/requests'),
  });
}

export function useAppointmentActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['appointment-requests'] });
    qc.invalidateQueries({ queryKey: ['appointments'] });
    qc.invalidateQueries({ queryKey: ['doctor-dashboard'] });
  };
  const approve = useMutation({
    mutationFn: (id: string) => apiFetch(`/appointments/requests/${id}/approve`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  const decline = useMutation({
    mutationFn: (id: string) => apiFetch(`/appointments/requests/${id}/decline`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  return { approve, decline };
}

export function useAppointmentManage() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['appointments'] });
    void qc.invalidateQueries({ queryKey: ['appointment-requests'] });
    void qc.invalidateQueries({ queryKey: ['doctor-dashboard'] });
  };
  const cancel = useMutation({
    mutationFn: (id: string) => apiFetch(`/appointments/${id}/cancel`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  const complete = useMutation({
    mutationFn: (id: string) => apiFetch(`/appointments/${id}/complete`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  const noShow = useMutation({
    mutationFn: (id: string) => apiFetch(`/appointments/${id}/no-show`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  return { cancel, complete, noShow };
}

export function useRefillRequests() {
  return useQuery({
    queryKey: ['refill-requests'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          patientId: string;
          patientName: string;
          patientPhone: string;
          initials: string;
          prescriptionId?: string | null;
          note?: string | null;
          createdAt: string;
        }>
      >('/refills'),
  });
}

export function useVitalAlerts() {
  return useQuery({
    queryKey: ['vital-alerts'],
    refetchInterval: 60_000,
    queryFn: () =>
      apiFetch<Array<{ patientId: string; name: string; init: string; label: string; at: string }>>('/vitals/alerts'),
  });
}

export function useRefillActions() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['refill-requests'] });
  const approve = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ ok: boolean; draftPrescriptionId: string | null }>(`/refills/${id}/approve`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  const decline = useMutation({
    mutationFn: (id: string) => apiFetch(`/refills/${id}/decline`, { method: 'POST' }),
    onSuccess: invalidate,
  });
  return { approve, decline };
}

export function useQueueActions(chamberIdOverride?: string) {
  const qc = useQueryClient();
  const role = sessionRole();
  const { chamberId: doctorChamberId } = useChamberId();
  const { chamberId: assistantChamberId } = useAssistantChamberId();
  const defaultChamberId = role === 'assistant' ? assistantChamberId : doctorChamberId;
  const chamberId = chamberIdOverride ?? defaultChamberId;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['queue-state'] });
    qc.invalidateQueries({ queryKey: ['doctor-dashboard'] });
    qc.invalidateQueries({ queryKey: ['assistant-dashboard'] });
  };

  const callNext = useMutation({
    mutationFn: () => apiFetch('/queue/call-next', { method: 'POST', body: JSON.stringify({ chamberId }) }),
    onSuccess: invalidate,
  });

  const complete = useMutation({
    mutationFn: () => apiFetch('/queue/complete', { method: 'POST', body: JSON.stringify({ chamberId }) }),
    onSuccess: invalidate,
  });

  const skip = useMutation({
    mutationFn: () => apiFetch('/queue/skip', { method: 'POST', body: JSON.stringify({ chamberId }) }),
    onSuccess: invalidate,
  });

  const checkIn = useMutation({
    mutationFn: (payload: {
      patientId: string;
      initialDiagnosis?: string;
      vitals?: { bp?: string; pulse?: number; weight?: number; glucose?: number; temp?: number; notes?: string };
    }) =>
      apiFetch<{ token: string }>('/queue/check-in', {
        method: 'POST',
        body: JSON.stringify({ chamberId, ...payload }),
      }),
    onSuccess: invalidate,
  });

  const setDiagnosis = useMutation({
    mutationFn: (payload: { entryId: string; initialDiagnosis: string }) =>
      apiFetch(`/queue/entries/${payload.entryId}/diagnosis`, {
        method: 'PATCH',
        body: JSON.stringify({ initialDiagnosis: payload.initialDiagnosis }),
      }),
    onSuccess: invalidate,
  });

  return { callNext, complete, skip, checkIn, setDiagnosis, chamberId };
}

export function useDoctorSettings() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['doctor-settings'],
    queryFn: () =>
      apiFetch<{
        worksWithoutAssistant: boolean;
        hasActiveAssistants: boolean;
        notifications: { queueSound: boolean; newReports: boolean; followUpReminders: boolean };
      }>('/doctor/settings'),
  });
  const update = useMutation({
    mutationFn: (body: {
      worksWithoutAssistant?: boolean;
      notifications?: { queueSound: boolean; newReports: boolean; followUpReminders: boolean };
    }) => apiFetch('/doctor/settings', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['doctor-settings'] }),
  });
  return { ...query, update };
}

export function useAppointmentSlots(opts: { doctorId?: string; chamberId?: string; enabled?: boolean }) {
  return useQuery({
    queryKey: ['appointment-slots', opts.doctorId, opts.chamberId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (opts.doctorId) params.set('doctorId', opts.doctorId);
      if (opts.chamberId) params.set('chamberId', opts.chamberId);
      return apiFetch<Array<{ id: string; startsAt: string; endsAt: string; chamberName: string }>>(
        `/appointment-slots?${params}`,
      );
    },
    enabled: !!opts.doctorId && (opts.enabled ?? true),
  });
}

export function useDoctorProfile() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['doctor-profile'],
    queryFn: () =>
      apiFetch<{
        id: string;
        name: string;
        email?: string | null;
        spec: string;
        bmdc?: string | null;
        init: string;
        grad: string;
        chambers: string;
        consultationFeeBdt?: number | null;
        consultationHours?: Record<string, string> | null;
        blood?: string | null;
        district?: string | null;
        area?: string | null;
        isBloodDonor?: boolean;
        lastDonationAt?: string | null;
        donationCount?: number;
        avatarUrl?: string | null;
        signatureUrl?: string | null;
        organizationName?: string | null;
        organizationKind?: string | null;
        organizationLogoUrl?: string | null;
      }>('/doctor/profile'),
  });
  const update = useMutation({
    mutationFn: (body: {
      name: string;
      spec: string;
      bmdc: string;
      consultationFeeBdt?: number;
      consultationHours?: Record<string, string>;
      blood?: string | null;
      district?: string | null;
      area?: string | null;
      isBloodDonor?: boolean;
      lastDonationAt?: string | null;
    }) =>
      apiFetch('/doctor/profile', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['doctor-profile'] }),
  });
  return { ...query, update };
}

export function useFollowUps() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['doctor-follow-ups'],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          name: string;
          init: string;
          phone: string;
          lastVisit?: string;
          daysOverdue: number;
          lastDiagnosis: string;
        }>
      >('/doctor/follow-ups'),
  });
  const remind = useMutation({
    mutationFn: (patientId: string) => apiFetch(`/doctor/follow-ups/${patientId}/remind`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['doctor-follow-ups'] }),
  });
  return { ...query, remind };
}

export function useDoctorAnalytics() {
  return useQuery({
    queryKey: ['doctor-analytics'],
    queryFn: () =>
      apiFetch<{
        weeklyVolume: Array<{
          label: string;
          patients: number;
          prescriptions: number;
          revenueBdt?: number;
          noShows?: number;
          visits?: number;
        }>;
        topDiagnoses: Array<{ label: string; count: number }>;
        peakHours?: Array<{ hour: number; count: number }>;
        outcomes?: {
          noShowRate: number;
          noShows: number;
          newVisits: number;
          returningVisits: number;
          revenue6wBdt: number;
        };
      }>('/doctor/analytics'),
  });
}

export function useDeskBilling() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['desk-billing'],
    queryFn: () =>
      apiFetch<{
        collectedToday: number;
        collectedDisplay: string;
        invoiceCount: number;
        pendingCount: number;
        invoices: Array<{
          id: string;
          appointmentId: string;
          patient: string;
          patientId: string;
          amount: string;
          amountBdt: number;
          status: string;
          date: string;
        }>;
      }>('/desk/billing'),
  });
  const create = useMutation({
    mutationFn: (body: { patientId: string; amountBdt: number; paid: boolean }) =>
      apiFetch('/desk/billing', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['desk-billing'] }),
  });
  const markPaid = useMutation({
    mutationFn: (appointmentId: string) =>
      apiFetch(`/desk/billing/${appointmentId}`, { method: 'PATCH' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['desk-billing'] }),
  });
  return { ...query, create, markPaid };
}

export function useStaffAppointmentRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      patientId: string;
      doctorId: string;
      chamberId?: string;
      reason?: string;
      initialDiagnosis?: string;
      preferredSlot?: string;
    }) => apiFetch('/appointments/requests', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['appointment-requests'] });
      qc.invalidateQueries({ queryKey: ['appointments'] });
    },
  });
}

export function useCreatePatient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; nameBn?: string; age: number; sex: string; blood: string; phone: string }) =>
      apiFetch<Patient>('/patients', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['patients'] }),
  });
}

export function useAssistantLinks() {
  return useQuery({
    queryKey: ['assistant-links'],
    queryFn: () =>
      apiFetch<
        Array<{
          doctor: { id: string; name: string; init: string; spec: string; grad: string };
          chambers: Array<{ id: string; name: string; city: string }>;
          link: { perms: string[]; status: string };
        }>
      >('/assistants/links'),
  });
}

export function useAssistantContext() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['assistant-context'],
    queryFn: () =>
      apiFetch<{ assistantId: string; doctorId: string; chamberId: string; permissions: string[] }>(
        '/assistants/context',
      ),
  });

  const update = useMutation({
    mutationFn: (body: { doctorId: string; chamberId: string }) =>
      apiFetch('/assistants/context', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assistant-context'] });
      qc.invalidateQueries({ queryKey: ['assistant-dashboard'] });
      qc.invalidateQueries({ queryKey: ['queue-state'] });
    },
  });

  return { ...query, update };
}

export function useSessionUser() {
  return getSession()?.user ?? null;
}

export function useDoctorAssistants() {
  return useQuery({
    queryKey: ['doctor-assistants'],
    queryFn: () =>
      apiFetch<
        Array<{
          assistantId: string;
          name: string;
          email: string | null;
          chamberIds: string[];
          perms: string[];
          status: string;
        }>
      >('/assistants'),
  });
}

export type AssistantInviteDelivery = {
  channel: 'email' | 'sms' | 'link';
  sent: boolean;
  demo?: boolean;
  error?: string;
};

export function useAssistantInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      phone?: string;
      email?: string;
      name: string;
      chamberIds: string[];
      perms: string[];
    }) =>
      apiFetch<{
        inviteUrl?: string;
        inviteToken?: string;
        delivery?: AssistantInviteDelivery;
      }>('/assistants/invites', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['doctor-assistants'] });
      qc.invalidateQueries({ queryKey: ['audit-log'] });
    },
  });
}

export function useRevokeAssistant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (assistantId: string) => apiFetch(`/assistants/${assistantId}/revoke`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['doctor-assistants'] });
      qc.invalidateQueries({ queryKey: ['audit-log'] });
    },
  });
}

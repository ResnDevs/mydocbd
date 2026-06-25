import type {
  Appointment,
  AssistantContext,
  AuditEntry,
  Chamber,
  Drug,
  HistoryEvent,
  Notification,
  Patient,
  PermissionKey,
  PortalRole,
  QueueEntry,
} from '@connected-care/types';
import { adminDashboard, staffMembers } from '../data/admin';
import {
  appointments,
  approveRequest,
  calendarEvents,
  declineRequest,
  pendingRequests,
  appointmentsThisWeek,
  type PendingAppointmentRequest,
} from '../data/appointments';
import { assistantDashboard } from '../data/assistant';
import { doctorDashboard } from '../data/dashboard';
import { drugs, searchDrugs } from '../data/drugs';
import { getHistoryForPatient } from '../data/history';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unreadCount,
} from '../data/notifications';
import { getPatientById, patients, primaryPatientId } from '../data/patients';
import type { QueueState, QueueVitals } from '../data/queue';
import {
  callNextPatient,
  checkInArrived,
  completeCurrentPatient,
  getQueueList,
  getQueueState,
  getStats,
  moveWaitingDown,
  moveWaitingUp,
  removeFromWaiting,
  setQueuePaused,
  skipCurrentPatient,
} from '../store/queueStore';
import { delay } from '../utils/delay';
import {
  CURRENT_ASSISTANT_ID,
  CURRENT_DOCTOR_ID,
  getAssistantContext,
  getAssistantsForDoctor,
  getAuditLog,
  getChambers,
  getLinksForAssistant,
  getLinksForDoctor,
  getPermissionsForContext,
  hasPermission,
  inviteAssistant,
  revokeAssistantAccess,
  setAssistantContext,
  updateAssistantAccess,
  type AssistantLinkView,
  type DoctorLinkView,
  type InviteInput,
} from '../store/relationshipStore';
import { permissionDefs } from '../data/relationships';

export { delay };

// ——— Patients ———

export async function fetchPatients(): Promise<Patient[]> {
  await delay();
  return [...patients];
}

export async function fetchPatient(id: string): Promise<Patient | null> {
  await delay();
  return getPatientById(id) ?? null;
}

export async function searchPatients(query: string): Promise<Patient[]> {
  await delay();
  const q = query.trim().toLowerCase();
  if (!q) return [...patients];
  return patients.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      p.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')),
  );
}

// ——— History ———

export async function fetchPatientHistory(patientId: string): Promise<HistoryEvent[]> {
  await delay();
  return getHistoryForPatient(patientId || primaryPatientId);
}

// ——— Queue ———

export async function fetchQueue(): Promise<QueueEntry[]> {
  await delay();
  return getQueueList();
}

export async function fetchQueueState(): Promise<QueueState> {
  await delay();
  return getQueueState();
}

export async function fetchQueueStats() {
  await delay();
  return getStats();
}

export async function checkInPatient(
  arrivedIndex: number,
  vitals?: QueueVitals | null,
): Promise<{ token: string } | null> {
  await delay();
  const result = checkInArrived(arrivedIndex, vitals);
  return result ? { token: result.token } : null;
}

export async function callNext(): Promise<QueueEntry | null> {
  await delay();
  const patient = callNextPatient();
  if (!patient) return null;
  return getQueueList().find((e) => e.token === patient.token) ?? null;
}

export async function completeCurrent(): Promise<void> {
  await delay();
  completeCurrentPatient();
}

export async function skipCurrent(): Promise<void> {
  await delay();
  skipCurrentPatient();
}

export async function reorderQueue(index: number, direction: 'up' | 'down'): Promise<void> {
  await delay();
  if (direction === 'up') moveWaitingUp(index);
  else moveWaitingDown(index);
}

export async function removeQueueEntry(index: number): Promise<void> {
  await delay();
  removeFromWaiting(index);
}

export async function pauseQueue(paused: boolean): Promise<void> {
  await delay();
  setQueuePaused(paused);
}

// ——— Drugs ———

export async function fetchDrugs(query?: string): Promise<Drug[]> {
  await delay();
  return query ? searchDrugs(query) : [...drugs];
}

export { drugPrices } from '../data/drugs';

// ——— Notifications ———

export async function fetchNotifications(role: PortalRole): Promise<Notification[]> {
  await delay();
  return [...getNotifications(role)];
}

export async function fetchUnreadNotificationCount(role: PortalRole): Promise<number> {
  await delay();
  return unreadCount(role);
}

export async function markNotificationAsRead(role: PortalRole, id: string): Promise<void> {
  await delay();
  markNotificationRead(role, id);
}

export async function markAllNotificationsAsRead(role: PortalRole): Promise<void> {
  await delay();
  markAllNotificationsRead(role);
}

// ——— Appointments ———

export async function fetchAppointments(): Promise<Appointment[]> {
  await delay();
  return [...appointments];
}

export async function fetchPendingAppointmentRequests(): Promise<PendingAppointmentRequest[]> {
  await delay();
  return [...pendingRequests];
}

export async function fetchCalendarEvents() {
  await delay();
  return [...calendarEvents];
}

export async function fetchAppointmentsThisWeek(): Promise<number> {
  await delay();
  return appointmentsThisWeek;
}

export async function approveAppointmentRequest(id: string): Promise<void> {
  await delay();
  approveRequest(id);
}

export async function declineAppointmentRequest(id: string): Promise<void> {
  await delay();
  declineRequest(id);
}

// ——— Dashboards ———

export async function fetchDoctorDashboard() {
  await delay();
  return { ...doctorDashboard };
}

export async function fetchAssistantDashboard() {
  await delay();
  return { ...assistantDashboard };
}

export async function fetchAdminDashboard() {
  await delay();
  return { ...adminDashboard };
}

export async function fetchStaffMembers() {
  await delay();
  return [...staffMembers];
}

// ——— Relationships & RBAC ———

export async function fetchDoctorChambers(doctorId = CURRENT_DOCTOR_ID): Promise<Chamber[]> {
  await delay();
  return getChambers(doctorId);
}

export async function fetchAssistantLinksForDoctor(
  doctorId = CURRENT_DOCTOR_ID,
  chamberFilter = 'all',
): Promise<AssistantLinkView[]> {
  await delay();
  return getLinksForDoctor(doctorId, chamberFilter);
}

export async function fetchDoctorLinksForAssistant(
  assistantId = CURRENT_ASSISTANT_ID,
): Promise<DoctorLinkView[]> {
  await delay();
  return getLinksForAssistant(assistantId);
}

export async function fetchAssistantContext(
  assistantId = CURRENT_ASSISTANT_ID,
): Promise<AssistantContext> {
  await delay();
  return getAssistantContext(assistantId);
}

export async function saveAssistantContext(ctx: AssistantContext): Promise<AssistantContext> {
  await delay();
  return setAssistantContext(ctx);
}

export async function fetchPermissionsForContext(ctx: AssistantContext): Promise<PermissionKey[]> {
  await delay();
  return getPermissionsForContext(ctx);
}

export async function checkAssistantPermission(
  ctx: AssistantContext,
  perm: PermissionKey,
): Promise<boolean> {
  await delay();
  return hasPermission(ctx, perm);
}

export async function fetchPermissionDefs() {
  await delay();
  return [...permissionDefs];
}

export async function sendAssistantInvite(input: InviteInput) {
  await delay();
  return inviteAssistant(input);
}

export async function editAssistantAccess(
  assistantId: string,
  input: { chamberIds: string[]; perms: PermissionKey[] },
  doctorId = CURRENT_DOCTOR_ID,
) {
  await delay();
  return updateAssistantAccess(assistantId, input, doctorId);
}

export async function revokeAssistant(assistantId: string, doctorId = CURRENT_DOCTOR_ID) {
  await delay();
  return revokeAssistantAccess(assistantId, doctorId);
}

export async function fetchAuditLog(limit = 50): Promise<AuditEntry[]> {
  await delay();
  return getAuditLog(limit);
}

export async function fetchAssistantsForDoctor(doctorId = CURRENT_DOCTOR_ID) {
  await delay();
  return getAssistantsForDoctor(doctorId);
}

import type {
  AssistantContext,
  AssistantProfile,
  AuditEntry,
  Chamber,
  DoctorAssistantLink,
  DoctorProfile,
  PermissionKey,
} from '@connected-care/types';
import {
  CURRENT_ASSISTANT_ID,
  CURRENT_DOCTOR_ID,
  chambers as defaultChambers,
  defaultAssistants,
  doctors as defaultDoctors,
  initialsFromName,
  permLabels,
} from '../data/relationships';

const REL_KEY = 'cc_relmodel_v1';
const CTX_KEY = 'cc_asst_ctx_v1';
const AUDIT_KEY = 'cc_audit_v1';

export interface AssistantLinkView {
  assistant: AssistantProfile;
  link: DoctorAssistantLink;
  chambers: Chamber[];
  otherDoctors: DoctorProfile[];
}

export interface DoctorLinkView {
  doctor: DoctorProfile;
  link: DoctorAssistantLink;
  chambers: Chamber[];
}

function loadAssistants(): AssistantProfile[] {
  try {
    const raw = localStorage.getItem(REL_KEY);
    if (raw) return JSON.parse(raw) as AssistantProfile[];
  } catch {
    /* ignore */
  }
  return structuredClone(defaultAssistants);
}

function saveAssistants(list: AssistantProfile[]): void {
  localStorage.setItem(REL_KEY, JSON.stringify(list));
}

function loadAudit(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    if (raw) return JSON.parse(raw) as AuditEntry[];
  } catch {
    /* ignore */
  }
  return [...defaultAuditEntries];
}

function saveAudit(entries: AuditEntry[]): void {
  localStorage.setItem(AUDIT_KEY, JSON.stringify(entries.slice(0, 200)));
}

const defaultAuditEntries: AuditEntry[] = [
  {
    id: 'aud-1',
    at: new Date(Date.now() - 3600000).toISOString(),
    actorId: 'a-nusrat',
    actorName: 'Nusrat Ara',
    actorRole: 'assistant',
    action: 'Checked in patient Tanvir Hasan',
    target: 'P-1042',
    detail: 'Token A-18 · Dhanmondi Chamber',
  },
  {
    id: 'aud-2',
    at: new Date(Date.now() - 7200000).toISOString(),
    actorId: 'd-ahmed',
    actorName: 'Dr. Rezaul Ahmed',
    actorRole: 'doctor',
    action: 'Viewed patient history',
    target: 'P-1042',
  },
  {
    id: 'aud-3',
    at: new Date(Date.now() - 86400000).toISOString(),
    actorId: 'a-rahim',
    actorName: 'Md. Rahim Uddin',
    actorRole: 'assistant',
    action: 'Confirmed appointment for Farhana Yasmin',
    target: 'appt-11',
  },
];

export function logAudit(entry: Omit<AuditEntry, 'id' | 'at'>): AuditEntry {
  const full: AuditEntry = {
    ...entry,
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
  };
  const entries = [full, ...loadAudit()];
  saveAudit(entries);
  return full;
}

export function getAuditLog(limit = 50): AuditEntry[] {
  return loadAudit().slice(0, limit);
}

export function getDoctors(): DoctorProfile[] {
  return [...defaultDoctors];
}

export function getDoctorById(id: string): DoctorProfile | undefined {
  return defaultDoctors.find((d) => d.id === id);
}

export function getChambers(doctorId?: string): Chamber[] {
  if (!doctorId) return [...defaultChambers];
  return defaultChambers.filter((c) => c.doctorId === doctorId);
}

export function getChamberById(id: string): Chamber | undefined {
  return defaultChambers.find((c) => c.id === id);
}

export function getAssistantById(id: string): AssistantProfile | undefined {
  return loadAssistants().find((a) => a.id === id);
}

export function getAssistantsForDoctor(doctorId: string = CURRENT_DOCTOR_ID): AssistantProfile[] {
  return loadAssistants().filter((a) => a.links.some((l) => l.doctorId === doctorId));
}

export function getLinksForDoctor(
  doctorId: string = CURRENT_DOCTOR_ID,
  chamberFilter: string = 'all',
): AssistantLinkView[] {
  const list = getAssistantsForDoctor(doctorId);
  return list
    .map((assistant) => {
      const link = assistant.links.find((l) => l.doctorId === doctorId)!;
      const chambers = link.chamberIds.map((id) => getChamberById(id)).filter(Boolean) as Chamber[];
      const otherDoctors = assistant.links
        .filter((l) => l.doctorId !== doctorId && l.status === 'active')
        .map((l) => getDoctorById(l.doctorId))
        .filter(Boolean) as DoctorProfile[];
      return { assistant, link, chambers, otherDoctors };
    })
    .filter((v) => chamberFilter === 'all' || v.link.chamberIds.includes(chamberFilter));
}

export function getLinksForAssistant(assistantId: string = CURRENT_ASSISTANT_ID): DoctorLinkView[] {
  const assistant = getAssistantById(assistantId);
  if (!assistant) return [];
  return assistant.links
    .filter((l) => l.status === 'active')
    .map((link) => ({
      doctor: getDoctorById(link.doctorId)!,
      link,
      chambers: link.chamberIds.map((id) => getChamberById(id)).filter(Boolean) as Chamber[],
    }))
    .filter((v) => v.doctor);
}

export function getAssistantContext(assistantId: string = CURRENT_ASSISTANT_ID): AssistantContext {
  const links = getLinksForAssistant(assistantId);
  try {
    const raw = localStorage.getItem(CTX_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as AssistantContext;
      if (saved.assistantId === assistantId) {
        const valid = links.some((l) => l.doctor.id === saved.doctorId);
        if (valid) {
          const link = links.find((l) => l.doctor.id === saved.doctorId)!;
          const chamberValid = link.chambers.some((c) => c.id === saved.chamberId);
          return {
            assistantId,
            doctorId: saved.doctorId,
            chamberId: chamberValid ? saved.chamberId : link.chambers[0]?.id ?? '',
          };
        }
      }
    }
  } catch {
    /* ignore */
  }
  const first = links[0];
  return {
    assistantId,
    doctorId: first?.doctor.id ?? CURRENT_DOCTOR_ID,
    chamberId: first?.chambers[0]?.id ?? 'c-dhanmondi',
  };
}

export function setAssistantContext(ctx: AssistantContext): AssistantContext {
  localStorage.setItem(CTX_KEY, JSON.stringify(ctx));
  return ctx;
}

export function getPermissionsForContext(ctx: AssistantContext): PermissionKey[] {
  const assistant = getAssistantById(ctx.assistantId);
  const link = assistant?.links.find((l) => l.doctorId === ctx.doctorId && l.status === 'active');
  return link?.perms ?? [];
}

export function hasPermission(ctx: AssistantContext, perm: PermissionKey): boolean {
  return getPermissionsForContext(ctx).includes(perm);
}

export interface InviteInput {
  contact: string;
  name: string;
  chamberIds: string[];
  perms: PermissionKey[];
  doctorId?: string;
}

export function inviteAssistant(input: InviteInput): AssistantProfile {
  const doctorId = input.doctorId ?? CURRENT_DOCTOR_ID;
  const doctor = getDoctorById(doctorId)!;
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contact);
  const isPhone = /^01[0-9]{9}$/.test(input.contact.replace(/\s/g, ''));
  const list = loadAssistants();
  let assistant = list.find(
    (a) =>
      (isEmail && a.email === input.contact) ||
      (isPhone && a.phone.replace(/\s/g, '') === input.contact.replace(/\s/g, '')),
  );

  if (assistant) {
    const existing = assistant.links.find((l) => l.doctorId === doctorId);
    if (existing) {
      existing.chamberIds = [...new Set([...existing.chamberIds, ...input.chamberIds])];
      existing.perms = [...new Set([...input.perms, ...existing.perms])];
      existing.status = 'active';
    } else {
      assistant.links.push({
        doctorId,
        chamberIds: input.chamberIds,
        perms: input.perms,
        status: 'pending',
      });
    }
  } else {
    const id = `a-${Math.random().toString(36).slice(2, 7)}`;
    assistant = {
      id,
      name: input.name || 'New assistant',
      email: isEmail ? input.contact : '—',
      phone: isPhone ? input.contact : '—',
      init: initialsFromName(input.name || 'NA') || '?',
      grad: 'linear-gradient(135deg,#E6C3CC,#8a3556)',
      links: [{ doctorId, chamberIds: input.chamberIds, perms: input.perms, status: 'pending' }],
    };
    list.push(assistant);
  }

  saveAssistants(list);
  logAudit({
    actorId: doctorId,
    actorName: doctor.name,
    actorRole: 'doctor',
    action: `Invited assistant ${assistant.name}`,
    target: assistant.id,
    detail: `${input.chamberIds.length} chambers · ${permLabels(input.perms).join(', ')}`,
  });
  return assistant;
}

export function updateAssistantAccess(
  assistantId: string,
  input: { chamberIds: string[]; perms: PermissionKey[] },
  doctorId: string = CURRENT_DOCTOR_ID,
): AssistantProfile | null {
  const list = loadAssistants();
  const assistant = list.find((a) => a.id === assistantId);
  if (!assistant) return null;
  const link = assistant.links.find((l) => l.doctorId === doctorId);
  if (!link) return null;
  link.chamberIds = input.chamberIds;
  link.perms = input.perms;
  link.status = 'active';
  saveAssistants(list);
  const doctor = getDoctorById(doctorId)!;
  logAudit({
    actorId: doctorId,
    actorName: doctor.name,
    actorRole: 'doctor',
    action: `Updated access for ${assistant.name}`,
    target: assistantId,
  });
  return assistant;
}

export function revokeAssistantAccess(
  assistantId: string,
  doctorId: string = CURRENT_DOCTOR_ID,
): boolean {
  const list = loadAssistants();
  const idx = list.findIndex((a) => a.id === assistantId);
  if (idx < 0) return false;
  const assistant = list[idx];
  assistant.links = assistant.links.filter((l) => l.doctorId !== doctorId);
  if (!assistant.links.length) list.splice(idx, 1);
  saveAssistants(list);
  const doctor = getDoctorById(doctorId)!;
  logAudit({
    actorId: doctorId,
    actorName: doctor.name,
    actorRole: 'doctor',
    action: `Revoked access for ${assistant.name}`,
    target: assistantId,
  });
  return true;
}

export { CURRENT_DOCTOR_ID, CURRENT_ASSISTANT_ID, permLabels };

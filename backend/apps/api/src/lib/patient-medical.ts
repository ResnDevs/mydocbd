import { prescriptionShareUrl } from '../services/sms.js';

export type HistoryEventRow = {
  id: string;
  type: string;
  cat: string;
  eventDate: Date;
  doc: string | null;
  summary: string;
  payload: unknown;
};

export type PrescriptionLineRow = {
  id?: string;
  name: string;
  generic: string | null;
  dose: string;
  timing: string;
  duration: string;
};

export type PrescriptionRow = {
  id: string;
  patientId: string;
  doctorId: string;
  dx: string | null;
  advice: unknown;
  clinicalNote?: string | null;
  chiefComplaints?: unknown;
  examination?: unknown;
  history?: string | null;
  investigations?: unknown;
  followUpDays?: number | null;
  followUpNote?: string | null;
  status: string;
  shareToken: string | null;
  issuedAt: Date | null;
  createdAt: Date;
  lines: PrescriptionLineRow[];
};

function asPayload(payload: unknown): Record<string, unknown> {
  return (payload as Record<string, unknown>) ?? {};
}

const HISTORY_COLORS: Record<string, [string, string]> = {
  rx: ['#E7F0FD', '#2563A8'],
  report: ['#FAEEF1', '#8a3556'],
  vitals: ['#ECEEF6', '#252B60'],
  note: ['#FBF6DC', '#8A7515'],
  clinical: ['#E8F2EE', '#3F7A68'],
};

export function resolveHistoryEventType(
  e: Pick<HistoryEventRow, 'type' | 'cat'>,
  payload: Record<string, unknown>,
): string {
  if (e.cat === 'rx' || e.type === 'Prescription') return 'prescription_issued';
  if (e.cat === 'report' || e.type === 'Report') return 'report_upload';
  if (e.cat === 'note' || e.type === 'Clinical note') return 'clinical_note';
  if (e.cat === 'vitals' || e.type === 'Vitals') return 'vitals_recorded';
  if (e.type === 'referral' || e.cat === 'clinical') return 'referral';
  if (e.type === 'import') return 'record_import';
  if (typeof payload.dx === 'string' && payload.dx.trim()) return 'diagnosis';
  return e.cat || 'other';
}

function formatHistoryReadable(e: HistoryEventRow, payload: Record<string, unknown>, eventType: string) {
  const dx = typeof payload.dx === 'string' ? payload.dx : null;
  const reportType = typeof payload.type === 'string' ? payload.type : null;
  const labSource = typeof payload.labSource === 'string' ? payload.labSource : null;
  const doctor = e.doc ?? 'Doctor';

  switch (eventType) {
    case 'prescription_issued':
      return {
        title: dx ? `Prescription — ${dx}` : 'Prescription issued',
        description: e.summary || (dx ? `Issued by ${doctor} for ${dx}` : `Issued by ${doctor}`),
      };
    case 'report_upload':
      return {
        title: reportType ? `Report — ${reportType}` : 'Report uploaded',
        description: [reportType, labSource].filter(Boolean).join(' · ') || e.summary || `Uploaded by ${doctor}`,
      };
    case 'diagnosis':
      return {
        title: dx ? `Diagnosis — ${dx}` : 'Diagnosis recorded',
        description: e.summary || (dx ? `Recorded by ${doctor}` : `Clinical update by ${doctor}`),
      };
    case 'clinical_note':
      return {
        title: 'Clinical note',
        description: e.summary || `Note from ${doctor}`,
      };
    case 'vitals_recorded':
      return {
        title: 'Vitals recorded',
        description: e.summary || `Recorded by ${doctor}`,
      };
    case 'referral':
      return {
        title: 'Referral',
        description: e.summary || `From ${doctor}`,
      };
    case 'record_import':
      return {
        title: 'Records imported',
        description: e.summary || 'Medical records imported',
      };
    default:
      return {
        title: e.type || eventType,
        description: e.summary,
      };
  }
}

export function serializePatientHistoryEvent(e: HistoryEventRow) {
  const payload = asPayload(e.payload);
  const eventType = resolveHistoryEventType(e, payload);
  const { title, description } = formatHistoryReadable(e, payload, eventType);

  return {
    id: e.id,
    type: e.type,
    cat: e.cat,
    eventType,
    title,
    description,
    titleKey: `patient.history.items.${e.id}.title`,
    descKey: `patient.history.items.${e.id}.desc`,
    date: e.eventDate.toISOString().slice(0, 10),
    summary: e.summary,
    doctor: e.doc,
    shareUrl: (payload.shareUrl as string) ?? null,
    shareToken: (payload.shareToken as string) ?? null,
    prescriptionId: (payload.prescriptionId as string) ?? null,
    reportId: (payload.reportId as string) ?? null,
    reportUrl: (payload.reportUrl as string) ?? null,
    dx: (payload.dx as string) ?? null,
  };
}

export function serializeDoctorHistoryEvent(e: HistoryEventRow) {
  const d = e.eventDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const payload = asPayload(e.payload);
  const eventType = resolveHistoryEventType(e, payload);
  const { title, description } = formatHistoryReadable(e, payload, eventType);

  return {
    id: e.id,
    type: e.type,
    cat: e.cat,
    eventType,
    title,
    description,
    date: String(d.getDate()).padStart(2, '0'),
    mon: months[d.getMonth()],
    monFull: months[d.getMonth()],
    year: String(d.getFullYear()),
    doc: e.doc,
    icon: (payload.icon as string) ?? (e.cat === 'report' ? 'report' : e.cat === 'rx' ? 'rx' : 'rx'),
    color: (payload.color as [string, string]) ?? HISTORY_COLORS[e.cat] ?? ['#E7F0FD', '#2563A8'],
    summary: e.summary,
    ...payload,
  };
}

export function serializePrescriptionLines(lines: PrescriptionLineRow[]) {
  return lines.map((l) => ({
    id: l.id,
    name: l.name,
    generic: l.generic,
    dose: l.dose,
    timing: l.timing,
    duration: l.duration,
  }));
}

export function serializePatientPrescription(
  rx: PrescriptionRow,
  doctor?: string | { name?: string | null; spec?: string | null; bmdc?: string | null; signatureUrl?: string | null } | null,
) {
  const docObj = typeof doctor === 'string' ? { name: doctor } : doctor;
  return {
    id: rx.id,
    patientId: rx.patientId,
    dx: rx.dx,
    advice: rx.advice,
    clinicalNote: rx.clinicalNote ?? null,
    chiefComplaints: rx.chiefComplaints ?? [],
    examination: rx.examination ?? {},
    history: rx.history ?? null,
    investigations: rx.investigations ?? [],
    followUpDays: rx.followUpDays ?? null,
    followUpNote: rx.followUpNote ?? null,
    lines: serializePrescriptionLines(rx.lines),
    issuedAt: rx.issuedAt?.toISOString() ?? null,
    shareToken: rx.shareToken,
    shareUrl: rx.shareToken ? prescriptionShareUrl(rx.shareToken) : null,
    doctorName: docObj?.name ?? null,
    doctorSpec: docObj?.spec ?? null,
    doctorBmdc: docObj?.bmdc ?? null,
    doctorSignatureUrl: docObj?.signatureUrl ?? null,
    status: rx.status,
    createdAt: rx.createdAt.toISOString(),
  };
}

export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

export function buildDiagnosisProblems(
  prescriptions: Array<{ id: string; dx: string | null; issuedAt: Date | null }>,
) {
  const byDx = new Map<string, { dx: string; lastSeenAt: string; prescriptionId: string }>();
  for (const rx of prescriptions) {
    if (!rx.dx?.trim() || !rx.issuedAt) continue;
    const key = rx.dx.trim().toLowerCase();
    const existing = byDx.get(key);
    const issuedAt = rx.issuedAt.toISOString();
    if (!existing || issuedAt > existing.lastSeenAt) {
      byDx.set(key, { dx: rx.dx.trim(), lastSeenAt: issuedAt, prescriptionId: rx.id });
    }
  }
  return [...byDx.values()].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

import { apiFetch } from './api';

export interface RxLineInput {
  name: string;
  generic?: string;
  dose: string;
  timing: string;
  duration: string;
}

/** Findings on examination (O/E). Temperature in °F, as chambers here write it. */
export interface RxExamination {
  bp?: string;
  pulse?: number;
  tempF?: number;
  weightKg?: number;
  heightCm?: number;
  spo2?: number;
  rr?: number;
  notes?: string;
}

/** The prescription's sections beside the diagnosis, the medicines and the advice. */
export interface RxSections {
  /** C/C: each complaint as written, e.g. "Fever for 3 days". */
  chiefComplaints: string[];
  /** O/E. */
  examination: RxExamination;
  /** Past illness, drug history, allergies in words. */
  history: string;
  /** Ix: tests advised, by name. */
  investigations: string[];
  /** Come back after this many days (null: no fixed follow-up). */
  followUpDays: number | null;
  /** What to bring or do at follow-up, e.g. "with reports". */
  followUpNote: string;
}

export const EMPTY_SECTIONS: RxSections = {
  chiefComplaints: [],
  examination: {},
  history: '',
  investigations: [],
  followUpDays: null,
  followUpNote: '',
};

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : []);

/** The sections as the server sent them, with anything missing made empty. */
export function sectionsFrom(dto: Partial<Record<keyof RxSections, unknown>> | null | undefined): RxSections {
  const exam = dto?.examination && typeof dto.examination === 'object' ? (dto.examination as RxExamination) : {};
  return {
    chiefComplaints: strings(dto?.chiefComplaints),
    examination: exam,
    history: typeof dto?.history === 'string' ? dto.history : '',
    investigations: strings(dto?.investigations),
    followUpDays: typeof dto?.followUpDays === 'number' ? dto.followUpDays : null,
    followUpNote: typeof dto?.followUpNote === 'string' ? dto.followUpNote : '',
  };
}

/** For the API: empty readings left out, text trimmed. */
export function sectionsPayload(s: RxSections) {
  const exam: RxExamination = {};
  for (const [k, v] of Object.entries(s.examination) as Array<[keyof RxExamination, string | number | undefined]>) {
    if (v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v))) continue;
    (exam as Record<string, unknown>)[k] = typeof v === 'string' ? v.trim() : v;
  }
  return {
    chiefComplaints: s.chiefComplaints.map((c) => c.trim()).filter(Boolean),
    examination: exam,
    history: s.history.trim(),
    investigations: s.investigations.map((c) => c.trim()).filter(Boolean),
    followUpDays: s.followUpDays,
    followUpNote: s.followUpNote.trim(),
  };
}

/** True when nothing has been written in any section. */
export function sectionsEmpty(s: RxSections) {
  return !s.chiefComplaints.length && !Object.keys(sectionsPayload(s).examination).length && !s.history.trim() && !s.investigations.length && s.followUpDays === null && !s.followUpNote.trim();
}

export interface PrescriptionDto extends Partial<Record<keyof RxSections, unknown>> {
  id: string;
  patientId: string;
  dx: string | null;
  advice: string[];
  clinicalNote?: string | null;
  status: string;
  shareToken: string | null;
  shareUrl: string | null;
  lines: RxLineInput[];
}

export interface PrescriptionDraftLoad {
  draft: PrescriptionDto | null;
  queueInitialDiagnosis: string | null;
  /**
   * The doctor's own most recent ISSUED prescription for this patient, offered
   * as a one-tap repeat. Never applied automatically — see PreviousRxCard.
   */
  lastIssued: (PrescriptionDto & { issuedAt?: string | null }) | null;
}

export async function fetchPatientPrescriptionDraft(patientId: string) {
  return apiFetch<PrescriptionDraftLoad>(`/patients/${patientId}/prescriptions/draft`);
}

export async function savePrescriptionDraft(input: {
  draftId?: string;
  patientId: string;
  dx: string;
  advice: string[];
  clinicalNote?: string;
  lines: RxLineInput[];
  sections?: RxSections;
}) {
  const clinicalNote = input.clinicalNote?.trim() || undefined;
  const sections = input.sections ? sectionsPayload(input.sections) : {};
  if (input.draftId) {
    return apiFetch<PrescriptionDto>(`/prescriptions/${input.draftId}`, {
      method: 'PUT',
      body: JSON.stringify({ dx: input.dx, advice: input.advice, clinicalNote, lines: input.lines, ...sections }),
    });
  }
  return apiFetch<PrescriptionDto>('/prescriptions', {
    method: 'POST',
    body: JSON.stringify({
      patientId: input.patientId,
      dx: input.dx,
      advice: input.advice,
      clinicalNote,
      lines: input.lines,
      ...sections,
    }),
  });
}

export async function issuePrescription(id: string, opts?: { clinicalNote?: string; advice?: string[]; dx?: string; sections?: RxSections }) {
  return apiFetch<PrescriptionDto & { sms: { sent: boolean; phone: string; shareUrl: string }; portal: { registered: boolean } }>(
    `/prescriptions/${id}/issue`,
    {
      method: 'POST',
      body: JSON.stringify({
        clinicalNote: opts?.clinicalNote,
        advice: opts?.advice,
        dx: opts?.dx,
        ...(opts?.sections ? sectionsPayload(opts.sections) : {}),
      }),
    },
  );
}

export async function fetchPublicPrescription(token: string) {
  return apiFetch<PrescriptionDto & {
    doctor: { name: string; spec: string; bmdc: string; signatureUrl?: string | null };
    patient: { name: string; phone: string; age: number; sex: string; blood: string; allergies: string[] };
    issuedAt: string;
    /** Set when this link was issued for a prescription since corrected: what is shown is the correction. */
    replaces: { id: string; reason: string | null } | null;
  }>(`/rx/${token}`);
}

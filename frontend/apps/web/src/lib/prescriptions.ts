import { apiFetch } from './api';

export interface RxLineInput {
  name: string;
  generic?: string;
  dose: string;
  timing: string;
  duration: string;
}

export interface PrescriptionDto {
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
}) {
  const clinicalNote = input.clinicalNote?.trim() || undefined;
  if (input.draftId) {
    return apiFetch<PrescriptionDto>(`/prescriptions/${input.draftId}`, {
      method: 'PUT',
      body: JSON.stringify({ dx: input.dx, advice: input.advice, clinicalNote, lines: input.lines }),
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
    }),
  });
}

export async function issuePrescription(id: string, opts?: { clinicalNote?: string; advice?: string[]; dx?: string }) {
  return apiFetch<PrescriptionDto & { sms: { sent: boolean; phone: string; shareUrl: string }; portal: { registered: boolean } }>(
    `/prescriptions/${id}/issue`,
    {
      method: 'POST',
      body: JSON.stringify({
        clinicalNote: opts?.clinicalNote,
        advice: opts?.advice,
        dx: opts?.dx,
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

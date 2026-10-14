import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useToast } from '@connected-care/ui';
import { apiFetch } from '../../lib/api';

interface Patient { id: string; name: string; age: number; sex: string; phone: string; blood: string }

/**
 * Admit a patient to one bed.
 *
 * The patient is searched, never typed: admitting a free-text name would create
 * a stay that cannot be joined to the record it belongs to.
 */
export function AdmitDialog({
  bed,
  onClose,
  onAdmitted,
}: {
  bed: { id: string; label: string; ward: string };
  onClose: () => void;
  onAdmitted: () => void;
}) {
  const { showToast } = useToast();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Patient | null>(null);
  const [reason, setReason] = useState('');
  const [attendantName, setAttendantName] = useState('');
  const [attendantPhone, setAttendantPhone] = useState('');

  const patients = useQuery<Patient[] | { items: Patient[] }>({
    queryKey: ['admit-patients', q],
    queryFn: () => (q.trim().length > 2 ? apiFetch(`/patients/search?q=${encodeURIComponent(q)}`) : apiFetch('/patients?limit=25')),
  });
  const rows: Patient[] = Array.isArray(patients.data) ? patients.data : patients.data?.items ?? [];

  const admit = useMutation({
    mutationFn: () =>
      apiFetch('/org/hospital/admissions', {
        method: 'POST',
        body: JSON.stringify({
          patientId: picked?.id,
          bedId: bed.id,
          reason: reason.trim() || undefined,
          attendantName: attendantName.trim() || undefined,
          attendantPhone: attendantPhone.trim() || undefined,
        }),
      }),
    onSuccess: () => { showToast(`${picked?.name} admitted to ${bed.label}`); onAdmitted(); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not admit'),
  });

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Admit to bed ${bed.label}`}>
      <div className="modal">
        <div className="card-h">
          <h3>Admit to {bed.ward} · {bed.label}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>

        <div style={{ padding: 16, display: 'grid', gap: 12 }}>
          {picked ? (
            <div className="rr-warn" style={{ alignItems: 'center' }}>
              <span>
                <b>{picked.name}</b> · {picked.age}{picked.sex} · {picked.blood} · {picked.phone}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(null)}>Change</button>
            </div>
          ) : (
            <>
              <label className="field">
                <span>Find the patient</span>
                <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or mobile" />
              </label>
              <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-card)' }}>
                {rows.length === 0 ? (
                  <p className="qrow-empty">No patient found. Register them at the desk first.</p>
                ) : (
                  rows.slice(0, 30).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="qrow"
                      style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, borderBottom: '1px solid var(--color-border)', padding: 10, cursor: 'pointer' }}
                      onClick={() => setPicked(p)}
                    >
                      <b>{p.name}</b> <span className="muted">{p.age}{p.sex} · {p.phone}</span>
                    </button>
                  ))
                )}
              </div>
            </>
          )}

          <label className="field">
            <span>Reason for admission</span>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Acute appendicitis" />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="field">
              <span>Attendant name</span>
              <input className="input" value={attendantName} onChange={(e) => setAttendantName(e.target.value)} />
            </label>
            <label className="field">
              <span>Attendant mobile</span>
              <input className="input" value={attendantPhone} onChange={(e) => setAttendantPhone(e.target.value)} />
            </label>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!picked || admit.isPending}
            onClick={() => admit.mutate()}
          >
            {admit.isPending ? 'Admitting…' : `Admit to ${bed.label}`}
          </button>
        </div>
      </div>
    </div>
  );
}

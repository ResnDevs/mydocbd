import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';
import { StudyFiles, uploadStudyFile, type StudyFile } from '../../components/StudyFiles';
import { PacsStudy } from '../../components/PacsStudy';

type Status = 'ordered' | 'performed' | 'reported' | 'signed' | 'cancelled';
type Study = {
  id: string;
  patient: { id: string; name?: string; age?: number; sex?: string };
  modality: string;
  studyName: string;
  bodyPart: string | null;
  clinicalNotes: string | null;
  priority: 'routine' | 'urgent';
  status: Status;
  orderedByName: string;
  createdAt: string;
  performedAt: string | null;
  performedByName: string | null;
  technicianNotes: string | null;
  studyRef: string | null;
  studyInstanceUid: string | null;
  findings: string | null;
  impression: string | null;
  reportedAt: string | null;
  reportedByName: string | null;
  signedAt: string | null;
  signedByName: string | null;
};

const MODALITIES: Array<[string, string]> = [
  ['xray', 'X-ray'],
  ['ultrasound', 'Ultrasound'],
  ['ct', 'CT'],
  ['mri', 'MRI'],
  ['ecg', 'ECG'],
  ['mammography', 'Mammography'],
  ['other', 'Other'],
];
const MODALITY_LABEL = Object.fromEntries(MODALITIES) as Record<string, string>;
const STATUS_LABEL: Record<Status, string> = {
  ordered: 'Waiting to be done',
  performed: 'Awaiting report',
  reported: 'Awaiting signature',
  signed: 'Signed',
  cancelled: 'Cancelled',
};
type Template = { id: string; modality: string; name: string; findings: string; impression: string; active: boolean };
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Portal = 'doctor' | 'desk' | 'org';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  if (portal === 'doctor') return <DoctorPortal activePage="imaging" title="Imaging">{children}</DoctorPortal>;
  if (portal === 'org') return <OrgPortal activePage="imaging" title="Imaging">{children}</OrgPortal>;
  return <AssistantPortal activePage="imaging" title="Imaging">{children}</AssistantPortal>;
}

/**
 * One study's next step, shown only to whoever may take it: the technician
 * performs, the radiologist reports and signs. The server refuses anyone else
 * and anything out of order; this only spares them a button that would fail.
 */
function StudyActions({ study, can }: { study: Study; can: (key: string) => boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [studyRef, setStudyRef] = useState('');
  const [studyUid, setStudyUid] = useState('');
  const [techNotes, setTechNotes] = useState('');
  const [findings, setFindings] = useState(study.findings ?? '');
  const [impression, setImpression] = useState(study.impression ?? '');
  const [price, setPrice] = useState('');
  const reporting = (study.status === 'performed' || study.status === 'reported') && can('imaging:report');
  const templates = useQuery({
    queryKey: ['imaging', 'templates', study.modality],
    queryFn: async () => (await apiFetch<{ templates: Template[] }>(`/imaging/templates?modality=${study.modality}`)).templates,
    enabled: reporting,
  });
  /** Start from a template; asks first rather than overwrite what is already written. */
  const applyTemplate = (id: string) => {
    const t = templates.data?.find((x) => x.id === id);
    if (!t) return;
    if ((findings.trim() || impression.trim()) && !window.confirm('Replace what is written with this template?')) return;
    setFindings(t.findings);
    setImpression(t.impression);
  };
  const detail = useQuery({ queryKey: ['imaging', 'detail', study.id], queryFn: () => apiFetch<{ images: StudyFile[] }>(`/imaging/orders/${study.id}`) });
  const upload = useMutation({
    mutationFn: (file: File) => uploadStudyFile(`/imaging/orders/${study.id}/images`, file),
    onSuccess: () => {
      showToast('Image attached');
      void qc.invalidateQueries({ queryKey: ['imaging', 'detail', study.id] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not attach the file'),
  });
  const bill = useMutation({
    mutationFn: () => apiFetch<{ number: string; totalBdt: number }>(`/invoices/from-imaging-order/${study.id}`, { method: 'POST', body: JSON.stringify({ unitPriceBdt: Number(price) }) }),
    onSuccess: (inv) => {
      showToast(`Billed as ${inv.number} for ৳${inv.totalBdt.toLocaleString('en-BD')}`);
      setPrice('');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not bill the study'),
  });

  const step = useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: 'POST' | 'PUT'; body?: unknown }) =>
      apiFetch(`/imaging/orders/${study.id}/${path}`, { method, body: JSON.stringify(body ?? {}) }),
    onSuccess: (_d, v) => {
      showToast(v.path === 'perform' ? 'Marked as done' : v.path === 'report' ? 'Report saved' : v.path === 'sign' ? 'Report signed and released' : 'Order cancelled');
      void qc.invalidateQueries({ queryKey: ['imaging'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not update the study'),
  });

  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 10, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      {study.clinicalNotes ? (
        <div>
          <span className="muted">Clinical notes · </span>
          {study.clinicalNotes}
        </div>
      ) : null}
      {study.performedAt ? (
        <div className="muted">
          Done {when(study.performedAt)} by {study.performedByName}
          {study.studyRef ? ` · ref ${study.studyRef}` : ''}
          {study.technicianNotes ? ` · ${study.technicianNotes}` : ''}
        </div>
      ) : null}

      {study.status === 'ordered' && can('imaging:perform') ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ width: 160 }}>
            <label>Study / accession ref</label>
            <input className="input" value={studyRef} onChange={(e) => setStudyRef(e.target.value)} />
          </div>
          <div className="auth-field" style={{ width: 260 }}>
            <label>PACS study UID (optional)</label>
            <input className="input" value={studyUid} onChange={(e) => setStudyUid(e.target.value)} placeholder="1.2.840…" />
          </div>
          <div className="auth-field" style={{ flex: '1 1 220px' }}>
            <label>Technician notes</label>
            <input className="input" value={techNotes} onChange={(e) => setTechNotes(e.target.value)} />
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={step.isPending}
            onClick={() => step.mutate({ path: 'perform', method: 'POST', body: { studyRef: studyRef.trim() || null, studyInstanceUid: studyUid.trim() || null, technicianNotes: techNotes.trim() || null } })}
          >
            Mark as done
          </button>
        </div>
      ) : null}

      {(study.status === 'performed' || study.status === 'reported') && can('imaging:report') ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {templates.data?.length ? (
            <div className="auth-field" style={{ maxWidth: 320 }}>
              <label>Start from a template</label>
              <select className="input" value="" onChange={(e) => applyTemplate(e.target.value)}>
                <option value="">Choose…</option>
                {templates.data.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="auth-field">
            <label>Findings</label>
            <textarea className="input" rows={4} value={findings} onChange={(e) => setFindings(e.target.value)} />
          </div>
          <div className="auth-field">
            <label>Impression</label>
            <textarea className="input" rows={2} value={impression} onChange={(e) => setImpression(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={step.isPending || findings.trim().length < 3 || impression.trim().length < 3}
              onClick={() => step.mutate({ path: 'report', method: 'PUT', body: { findings: findings.trim(), impression: impression.trim() } })}
            >
              {study.status === 'reported' ? 'Update report' : 'Save report'}
            </button>
            {study.status === 'reported' && can('imaging:sign') ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={step.isPending}
                onClick={() => {
                  if (window.confirm('Sign and release this report to the patient? It cannot be changed afterwards.')) step.mutate({ path: 'sign', method: 'POST' });
                }}
              >
                Sign and release
              </button>
            ) : null}
          </div>
        </div>
      ) : study.findings ? (
        <div style={{ display: 'grid', gap: 6 }}>
          <div>
            <div className="muted" style={{ fontSize: 12 }}>Findings</div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{study.findings}</div>
          </div>
          <div>
            <div className="muted" style={{ fontSize: 12 }}>Impression</div>
            <div style={{ whiteSpace: 'pre-wrap', fontWeight: 600 }}>{study.impression}</div>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            Reported by {study.reportedByName}
            {study.signedAt ? ` · signed ${when(study.signedAt)} by ${study.signedByName}` : ' · not yet signed'}
          </div>
        </div>
      ) : null}

      {study.status === 'reported' && !can('imaging:report') && can('imaging:sign') ? (
        <div>
          <button type="button" className="btn btn-primary btn-sm" disabled={step.isPending} onClick={() => step.mutate({ path: 'sign', method: 'POST' })}>
            Sign and release
          </button>
        </div>
      ) : null}

      <StudyFiles files={detail.data?.images ?? []} path={`/imaging/orders/${study.id}/images/`} />
      {study.studyInstanceUid ? <PacsStudy orderId={study.id} /> : null}
      {(study.status === 'performed' || study.status === 'reported') && can('imaging:perform') ? (
        <label className="btn btn-soft btn-sm" style={{ width: 'fit-content', cursor: 'pointer' }}>
          {upload.isPending ? 'Uploading…' : 'Attach image or film'}
          <input
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.pdf,.dcm"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload.mutate(f);
              e.target.value = '';
            }}
          />
        </label>
      ) : null}
      {study.status !== 'cancelled' && can('invoice:create') ? (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input className="input" style={{ width: 120 }} type="number" min={0} placeholder="Price ৳" value={price} onChange={(e) => setPrice(e.target.value)} />
          <button type="button" className="btn btn-ghost btn-sm" disabled={price === '' || bill.isPending} onClick={() => bill.mutate()}>
            Bill this study
          </button>
        </div>
      ) : null}

      {study.status === 'ordered' && can('imaging:create') ? (
        <div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={step.isPending}
            onClick={() => {
              if (window.confirm(`Cancel the ${study.studyName} order?`)) step.mutate({ path: 'cancel', method: 'POST' });
            }}
          >
            Cancel order
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function ImagingPage({ portal }: { portal: Portal }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can, isLoading: permsLoading } = useMyPermissions();
  const [view, setView] = useState<'open' | 'signed' | 'all'>('open');
  const [open, setOpen] = useState<string | null>(null);
  const [patientId, setPatientId] = useState('');
  const [modality, setModality] = useState('xray');
  const [studyName, setStudyName] = useState('');
  const [bodyPart, setBodyPart] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [clinicalNotes, setClinicalNotes] = useState('');

  const canOrder = can('imaging:create');
  const patients = useQuery({
    queryKey: ['imaging-patients'],
    queryFn: async () => (await apiFetch<{ items: Array<{ id: string; name: string }> }>('/patients?limit=500')).items,
    enabled: canOrder,
  });
  const list = useQuery({
    queryKey: ['imaging', view],
    queryFn: () => apiFetch<{ orders: Study[] }>(`/imaging/orders${view === 'open' ? '?open=1' : view === 'signed' ? '?status=signed' : ''}`),
    // Asked without the permission, the list is refused -- and an empty list
    // then read as "nothing ordered" to someone who simply may not look.
    enabled: can('imaging:read'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/imaging/orders', {
        method: 'POST',
        body: JSON.stringify({
          patientId,
          modality,
          studyName: studyName.trim(),
          bodyPart: bodyPart.trim() || null,
          clinicalNotes: clinicalNotes.trim() || null,
          priority: urgent ? 'urgent' : 'routine',
        }),
      }),
    onSuccess: () => {
      showToast('Imaging ordered');
      setStudyName('');
      setBodyPart('');
      setClinicalNotes('');
      setUrgent(false);
      void qc.invalidateQueries({ queryKey: ['imaging'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not order'),
  });

  const orders = list.data?.orders ?? [];

  return (
    <Frame portal={portal}>
      <PageHeader
        title="Imaging"
        subtitle="X-ray, ultrasound, CT and MRI — from the order to the signed report"
        actions={
          <div style={{ display: 'flex', gap: 6 }}>
            {(['open', 'signed', 'all'] as const).map((v) => (
              <button key={v} type="button" className={`btn btn-sm ${view === v ? 'btn-primary' : 'btn-soft'}`} onClick={() => setView(v)}>
                {v === 'open' ? 'Worklist' : v === 'signed' ? 'Signed' : 'All'}
              </button>
            ))}
          </div>
        }
      />

      {canOrder ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Order imaging</h3>
          </div>
          <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="auth-field" style={{ flex: '1 1 200px' }}>
              <label>Patient</label>
              <select className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                <option value="">Choose a patient…</option>
                {(patients.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.id}
                  </option>
                ))}
              </select>
            </div>
            <div className="auth-field" style={{ width: 140 }}>
              <label>Modality</label>
              <select className="input" value={modality} onChange={(e) => setModality(e.target.value)}>
                {MODALITIES.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="auth-field" style={{ flex: '1 1 180px' }}>
              <label>Study</label>
              <input className="input" value={studyName} onChange={(e) => setStudyName(e.target.value)} placeholder="Chest PA view" />
            </div>
            <div className="auth-field" style={{ flex: '1 1 120px' }}>
              <label>Body part</label>
              <input className="input" value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} placeholder="Chest" />
            </div>
            <div className="auth-field" style={{ flex: '1 1 100%' }}>
              <label>Clinical notes</label>
              <input className="input" value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} placeholder="Reason for the study" />
            </div>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
              <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
              Urgent
            </label>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!patientId || studyName.trim().length < 2 || create.isPending}
              onClick={() => create.mutate()}
            >
              Order
            </button>
          </div>
        </Card>
      ) : null}

      <Card>
        <div style={{ padding: 12 }}>
          {permsLoading || list.isLoading ? (
            <p className="muted">Loading…</p>
          ) : !can('imaging:read') ? (
            <p className="muted" style={{ textAlign: 'center', padding: 32 }}>
              Imaging is for the radiology team and the doctors who order it. Ask your administrator for a radiology role.
            </p>
          ) : list.isError ? (
            <p className="muted" style={{ textAlign: 'center', padding: 32 }}>
              The imaging list could not be loaded. Try again.
            </p>
          ) : orders.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 32 }}>
              {view === 'open' ? 'Nothing waiting' : view === 'signed' ? 'No signed reports yet' : 'No imaging ordered yet'}
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {orders.map((o) => (
                <div
                  key={o.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    border: '1px solid var(--color-border)',
                    borderRadius: 10,
                  }}
                >
                  <div>
                    <strong>{o.studyName}</strong>
                    <span className="muted">
                      {' '}
                      · {MODALITY_LABEL[o.modality] ?? o.modality}
                      {o.bodyPart ? ` · ${o.bodyPart}` : ''}
                    </span>
                    <div style={{ fontSize: 13, marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span>
                        {o.patient.name ?? o.patient.id}
                        {o.patient.age ? `, ${o.patient.age}${o.patient.sex ?? ''}` : ''}
                      </span>
                      <Badge variant={o.status === 'signed' ? 'success' : o.status === 'cancelled' ? 'muted' : 'yellow'}>{STATUS_LABEL[o.status]}</Badge>
                      {o.priority === 'urgent' ? <Badge variant="danger">Urgent</Badge> : null}
                      <span className="muted">
                        · ordered {when(o.createdAt)} by {o.orderedByName}
                      </span>
                    </div>
                  </div>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === o.id ? null : o.id))}>
                    {open === o.id ? 'Hide' : 'Open'}
                  </button>
                  {open === o.id ? <StudyActions key={`${o.id}-${o.status}`} study={o} can={can} /> : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
      {can('imaging:sign') ? <TemplatesCard /> : null}
    </Frame>
  );
}

/** Report templates, kept by those who sign reports. Retired, never deleted. */
function TemplatesCard() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ modality: 'xray', name: '', findings: '', impression: '' });
  const list = useQuery({ queryKey: ['imaging', 'templates', 'all'], queryFn: async () => (await apiFetch<{ templates: Template[] }>('/imaging/templates?all=true')).templates });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['imaging', 'templates'] });
  const create = useMutation({
    mutationFn: () => apiFetch('/imaging/templates', { method: 'POST', body: JSON.stringify({ ...f, name: f.name.trim(), findings: f.findings.trim(), impression: f.impression.trim() }) }),
    onSuccess: () => {
      showToast('Template saved');
      setF((x) => ({ ...x, name: '', findings: '', impression: '' }));
      refresh();
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not save the template'),
  });
  const toggle = useMutation({
    mutationFn: (t: Template) => apiFetch(`/imaging/templates/${t.id}`, { method: 'PATCH', body: JSON.stringify({ active: !t.active }) }),
    onSuccess: refresh,
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not update the template'),
  });
  return (
    <Card style={{ marginTop: 16 }}>
      <PageHeader title="Report templates" subtitle="The normal study a report starts from, per modality" />
      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ width: 150 }}>
            <label>Modality</label>
            <select className="input" value={f.modality} onChange={(e) => setF((x) => ({ ...x, modality: e.target.value }))}>
              {MODALITIES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="auth-field" style={{ flex: '1 1 220px' }}>
            <label>Name</label>
            <input className="input" placeholder="Normal chest PA" value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} />
          </div>
        </div>
        <div className="auth-field">
          <label>Findings</label>
          <textarea className="input" rows={3} value={f.findings} onChange={(e) => setF((x) => ({ ...x, findings: e.target.value }))} />
        </div>
        <div className="auth-field">
          <label>Impression</label>
          <textarea className="input" rows={2} value={f.impression} onChange={(e) => setF((x) => ({ ...x, impression: e.target.value }))} />
        </div>
        <div>
          <button type="button" className="btn btn-soft btn-sm" disabled={f.name.trim().length < 2 || !f.findings.trim() || !f.impression.trim() || create.isPending} onClick={() => create.mutate()}>
            Add template
          </button>
        </div>
        {(list.data ?? []).map((t) => (
          <div key={t.id} style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--color-border)', paddingTop: 6 }}>
            <span>
              <strong>{t.name}</strong> <span className="muted">· {MODALITY_LABEL[t.modality] ?? t.modality}</span> {t.active ? null : <Badge variant="muted">retired</Badge>}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate(t)}>
              {t.active ? 'Retire' : 'Restore'}
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

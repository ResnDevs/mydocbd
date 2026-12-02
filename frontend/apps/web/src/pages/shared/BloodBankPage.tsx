import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { LabPortal } from '../../layouts/LabPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';
import { HaemovigilanceTab, SplitForm, StorageTab, StoreForm } from './BloodBankExtras';

type Status = 'quarantine' | 'available' | 'reserved' | 'issued' | 'discarded' | 'expired' | 'processed';
type Unit = {
  id: string;
  unitNo: string;
  donorName: string | null;
  bloodGroup: string;
  component: string;
  volumeMl: number;
  collectedAt: string;
  expiresAt: string;
  expired: boolean;
  status: Status;
  screenedByName: string | null;
  reservedFor: { id: string; name: string } | null;
  discardReason: string | null;
  parentUnitId: string | null;
  fridge: { id: string; name: string } | null;
  onHold: boolean;
};
type UnitDetail = Unit & {
  crossmatches: Array<{ id: string; patient: { id: string; name: string; blood: string }; result: string; method: string; antibodyScreen: string; groupNote: string | null; testedByName: string; testedAt: string }>;
  issue: {
    patient: { id: string; name: string };
    issuedByName: string;
    issuedAt: string;
    transfusion: { checkedByName: string; secondCheckerName: string; startedAt: string; completedAt: string | null; reaction: string; reactionNotes: string | null } | null;
  } | null;
};

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const COMPONENTS: Array<[string, string]> = [
  ['whole_blood', 'Whole blood'],
  ['packed_red_cells', 'Packed red cells'],
  ['platelets', 'Platelets'],
  ['plasma', 'Plasma'],
  ['cryoprecipitate', 'Cryoprecipitate'],
];
const COMPONENT_LABEL = Object.fromEntries(COMPONENTS) as Record<string, string>;
const TESTS: Array<[string, string]> = [
  ['hiv', 'HIV'],
  ['hbsag', 'HBsAg'],
  ['hcv', 'HCV'],
  ['syphilis', 'Syphilis'],
  ['malaria', 'Malaria'],
];
const STATUS_BADGE: Record<Status, 'yellow' | 'success' | 'blue' | 'muted' | 'danger'> = {
  quarantine: 'yellow',
  available: 'success',
  reserved: 'blue',
  issued: 'muted',
  discarded: 'danger',
  expired: 'danger',
  processed: 'muted',
};
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

type Portal = 'admin' | 'desk' | 'doctor' | 'lab' | 'org';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  const props = { activePage: 'blood-bank', title: 'Blood bank' };
  if (portal === 'admin') return <AdminPortal {...props}>{children}</AdminPortal>;
  if (portal === 'doctor') return <DoctorPortal {...props}>{children}</DoctorPortal>;
  if (portal === 'lab') return <LabPortal {...props}>{children}</LabPortal>;
  if (portal === 'org') return <OrgPortal {...props}>{children}</OrgPortal>;
  return <AssistantPortal {...props}>{children}</AssistantPortal>;
}

/** The next step for one unit, shown only to whoever may take it. The server refuses anything out of order. */
function UnitActions({ unit, can }: { unit: Unit; can: (key: string) => boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ['blood', 'unit', unit.id], queryFn: () => apiFetch<UnitDetail>(`/blood/units/${unit.id}`) });
  const patients = useQuery({
    queryKey: ['blood', 'patients'],
    queryFn: async () => (await apiFetch<{ items: Array<{ id: string; name: string; blood?: string }> }>('/patients?limit=500')).items,
    enabled: unit.status === 'available',
  });
  const [screen, setScreen] = useState<Record<string, string>>({});
  const [patientId, setPatientId] = useState('');
  const [reason, setReason] = useState('');
  const [serology, setSerology] = useState({ antibodyScreen: 'not_done', method: 'immediate_spin' });
  const [tx, setTx] = useState({ secondCheckerName: '', reaction: 'none', reactionNotes: '' });
  // A match the group rules allow only with a note: shown, then accepted knowingly.
  const [noteToAccept, setNoteToAccept] = useState<string | null>(null);
  const canTest = can('blood:read') && (can('blood:administer') || can('result:enter'));

  const act = useMutation({
    mutationFn: ({ path, body, method }: { path: string; body?: unknown; method?: 'POST' | 'PATCH' }) => apiFetch(`/blood/units/${unit.id}/${path}`, { method: method ?? 'POST', body: JSON.stringify(body ?? {}) }),
    onSuccess: (_d, v) => {
      setNoteToAccept(null);
      showToast({ screen: 'Screening recorded', crossmatch: 'Crossmatch recorded', release: 'Released for transfusion', unreserve: 'Returned to stock', discard: 'Unit discarded', transfusion: 'Transfusion recorded' }[v.path] ?? 'Done');
      void qc.invalidateQueries({ queryKey: ['blood'] });
    },
    onError: (e, v) => {
      const message = errorText(e, 'Could not update the unit');
      if (v.path === 'crossmatch' && message.includes('Accept the note')) setNoteToAccept(message.replace(/\s*Accept the note to record this match\.?$/, ''));
      else showToast(message);
    },
  });

  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 10, paddingTop: 8, borderTop: '1px dashed var(--color-border)', fontSize: 13 }}>
      {unit.status === 'quarantine' && canTest ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          {TESTS.map(([k, label]) => (
            <div key={k} className="auth-field" style={{ width: 120 }}>
              <label>{label}</label>
              <select className="input" value={screen[k] ?? ''} onChange={(e) => setScreen((s) => ({ ...s, [k]: e.target.value }))}>
                <option value="" disabled>
                  —
                </option>
                <option value="negative">Negative</option>
                <option value="reactive">Reactive</option>
              </select>
            </div>
          ))}
          <button type="button" className="btn btn-primary btn-sm" disabled={TESTS.some(([k]) => !screen[k]) || act.isPending} onClick={() => act.mutate({ path: 'screen', body: screen })}>
            Record screening
          </button>
        </div>
      ) : null}

      {unit.status === 'available' && canTest ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ flex: '1 1 240px' }}>
            <label>Crossmatch for patient</label>
            <select className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              <option value="">Choose a patient…</option>
              {(patients.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.id}
                  {p.blood ? ` · ${p.blood}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="auth-field" style={{ width: 150 }}>
            <label>Antibody screen</label>
            <select className="input" value={serology.antibodyScreen} onChange={(e) => setSerology((x) => ({ ...x, antibodyScreen: e.target.value }))}>
              <option value="not_done">Not done</option>
              <option value="negative">Negative</option>
              <option value="positive">Positive</option>
            </select>
          </div>
          <div className="auth-field" style={{ width: 150 }}>
            <label>Method</label>
            <select className="input" value={serology.method} onChange={(e) => setSerology((x) => ({ ...x, method: e.target.value }))}>
              <option value="immediate_spin">Immediate spin</option>
              <option value="antiglobulin">Antiglobulin</option>
            </select>
          </div>
          <button type="button" className="btn btn-primary btn-sm" disabled={!patientId || act.isPending || unit.onHold} onClick={() => act.mutate({ path: 'crossmatch', body: { patientId, result: 'compatible', ...serology } })}>
            Compatible — reserve
          </button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!patientId || act.isPending} onClick={() => act.mutate({ path: 'crossmatch', body: { patientId, result: 'incompatible', ...serology } })}>
            Incompatible
          </button>
          {noteToAccept ? (
            <div className="rr-warn" style={{ flexBasis: '100%', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ flex: '1 1 300px' }}>{noteToAccept}</span>
              <button type="button" className="btn btn-primary btn-sm" disabled={act.isPending} onClick={() => act.mutate({ path: 'crossmatch', body: { patientId, result: 'compatible', acceptNote: true, ...serology } })}>
                Accept the note and reserve
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNoteToAccept(null)}>
                Choose another unit
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {unit.onHold ? <div className="rr-warn">On hold after an out-of-range fridge reading: the blood bank officer keeps or discards it on the Storage tab.</div> : null}

      {['quarantine', 'available', 'reserved'].includes(unit.status) && can('blood:administer') ? <StoreForm unitId={unit.id} component={unit.component} current={unit.fridge?.id ?? null} /> : null}

      {unit.component === 'whole_blood' && ['quarantine', 'available'].includes(unit.status) && !unit.expired && !unit.onHold && can('blood:administer') ? <SplitForm unitId={unit.id} unitNo={unit.unitNo} volumeMl={unit.volumeMl} /> : null}

      {unit.status === 'reserved' && unit.reservedFor ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <span>
            Reserved for <strong>{unit.reservedFor.name}</strong>
          </span>
          {can('blood:release') ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={act.isPending || unit.expired || unit.onHold}
              onClick={() => {
                if (window.confirm(`Release unit ${unit.unitNo} for transfusion to ${unit.reservedFor!.name}? Check the patient and the label at the bedside.`)) {
                  act.mutate({ path: 'release', body: { patientId: unit.reservedFor!.id } });
                }
              }}
            >
              Release for transfusion
            </button>
          ) : null}
          {can('blood:administer') ? (
            <button type="button" className="btn btn-ghost btn-sm" disabled={act.isPending} onClick={() => act.mutate({ path: 'unreserve' })}>
              Return to stock
            </button>
          ) : null}
        </div>
      ) : null}

      {unit.status === 'issued' && (can('blood:release') || can('vitals:create')) && detail.data && !detail.data.issue?.transfusion ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ flex: '1 1 200px' }}>
            <label>Second bedside checker</label>
            <input className="input" value={tx.secondCheckerName} onChange={(e) => setTx((x) => ({ ...x, secondCheckerName: e.target.value }))} />
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={tx.secondCheckerName.trim().length < 2 || act.isPending}
            onClick={() => act.mutate({ path: 'transfusion', body: { secondCheckerName: tx.secondCheckerName.trim(), startedAt: new Date().toISOString() } })}
          >
            Start transfusion
          </button>
        </div>
      ) : null}
      {detail.data?.issue?.transfusion && (can('blood:release') || can('vitals:create')) ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          {!detail.data.issue.transfusion.completedAt ? (
            <button type="button" className="btn btn-soft btn-sm" disabled={act.isPending} onClick={() => act.mutate({ path: 'transfusion', method: 'PATCH', body: { completedAt: new Date().toISOString() } })}>
              Transfusion finished
            </button>
          ) : null}
          <select className="input" style={{ width: 140 }} value={tx.reaction} onChange={(e) => setTx((x) => ({ ...x, reaction: e.target.value }))}>
            {['none', 'febrile', 'allergic', 'haemolytic', 'taco', 'trali', 'other'].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <input className="input" style={{ flex: '1 1 200px' }} placeholder="What happened" value={tx.reactionNotes} onChange={(e) => setTx((x) => ({ ...x, reactionNotes: e.target.value }))} />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={tx.reaction === 'none' || tx.reactionNotes.trim().length < 3 || act.isPending}
            onClick={() => act.mutate({ path: 'transfusion', method: 'PATCH', body: { reaction: tx.reaction, reactionNotes: tx.reactionNotes.trim() } })}
          >
            Record reaction
          </button>
        </div>
      ) : null}

      {['quarantine', 'available', 'reserved'].includes(unit.status) && can('blood:administer') ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ flex: '1 1 220px' }}>
            <label>Discard reason</label>
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Bag damaged" />
          </div>
          <button type="button" className="btn btn-ghost btn-sm" disabled={reason.trim().length < 3 || act.isPending} onClick={() => act.mutate({ path: 'discard', body: { reason: reason.trim() } })}>
            Discard
          </button>
        </div>
      ) : null}

      {detail.data && (detail.data.crossmatches.length > 0 || detail.data.issue) ? (
        <div style={{ display: 'grid', gap: 4 }}>
          <div className="muted" style={{ fontSize: 12 }}>History</div>
          {detail.data.crossmatches.map((c) => (
            <div key={c.id} className="muted">
              {when(c.testedAt)} · crossmatch {c.result} ({c.method.replace('_', ' ')}, antibody screen {c.antibodyScreen.replace('_', ' ')}) for {c.patient.name} ({c.patient.blood}) by {c.testedByName}
              {c.groupNote ? ` · note accepted: ${c.groupNote}` : ''}
            </div>
          ))}
          {detail.data.issue ? (
            <div>
              {when(detail.data.issue.issuedAt)} · <strong>issued</strong> to {detail.data.issue.patient.name} by {detail.data.issue.issuedByName}
            </div>
          ) : null}
          {detail.data.issue?.transfusion ? (
            <div>
              {when(detail.data.issue.transfusion.startedAt)} · <strong>transfused</strong>, checked by {detail.data.issue.transfusion.checkedByName} and {detail.data.issue.transfusion.secondCheckerName}
              {detail.data.issue.transfusion.completedAt ? ` · finished ${when(detail.data.issue.transfusion.completedAt)}` : ' · running'}
              {detail.data.issue.transfusion.reaction !== 'none' ? ` · reaction: ${detail.data.issue.transfusion.reaction} — ${detail.data.issue.transfusion.reactionNotes ?? ''}` : ''}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function BloodBankPage({ portal }: { portal: Portal }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can, isLoading } = useMyPermissions();
  const [tab, setTab] = useState<'units' | 'storage' | 'haemovigilance'>('units');
  const [status, setStatus] = useState<Status | ''>('');
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState({ unitNo: '', bloodGroup: 'O+', component: 'packed_red_cells', volumeMl: '350', collectedAt: '', donorId: '', donorName: '' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const canRead = can('blood:read');
  const canAdminister = can('blood:administer');

  const stock = useQuery({
    queryKey: ['blood', 'stock'],
    queryFn: () => apiFetch<{ stock: Array<{ bloodGroup: string; component: string; units: number }>; expiringSoon: number }>('/blood/stock'),
    enabled: canRead,
  });
  const units = useQuery({
    queryKey: ['blood', 'units', status],
    queryFn: async () => (await apiFetch<{ units: Unit[] }>(`/blood/units${status ? `?status=${status}` : ''}`)).units,
    enabled: canRead,
  });
  const donors = useQuery({
    queryKey: ['blood', 'donors'],
    queryFn: async () => (await apiFetch<{ items: Array<{ id: string; name: string; bloodGroup: string }> }>('/admin/blood/donors?limit=500')).items,
    enabled: canAdminister,
  });

  const receive = useMutation({
    mutationFn: () =>
      apiFetch('/blood/units', {
        method: 'POST',
        body: JSON.stringify({
          unitNo: form.unitNo.trim(),
          bloodGroup: form.bloodGroup,
          component: form.component,
          volumeMl: Number(form.volumeMl),
          collectedAt: new Date(form.collectedAt).toISOString(),
          donorId: form.donorId || null,
          donorName: form.donorId ? null : form.donorName.trim() || null,
        }),
      }),
    onSuccess: () => {
      showToast('Unit received into quarantine');
      setForm((f) => ({ ...f, unitNo: '', donorId: '', donorName: '' }));
      void qc.invalidateQueries({ queryKey: ['blood'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not receive the unit')),
  });
  const expire = useMutation({
    mutationFn: () => apiFetch<{ expired: number }>('/blood/units/expire', { method: 'POST', body: '{}' }),
    onSuccess: (r) => {
      showToast(`${r.expired} unit${r.expired === 1 ? '' : 's'} marked expired`);
      void qc.invalidateQueries({ queryKey: ['blood'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not sweep expired units')),
  });

  return (
    <Frame portal={portal}>
      <PageHeader
        title="Blood bank"
        subtitle="Units from collection to transfusion: screening, crossmatch, release"
        actions={
          canAdminister ? (
            <button type="button" className="btn btn-soft btn-sm" disabled={expire.isPending} onClick={() => expire.mutate()}>
              Mark expired units
            </button>
          ) : null
        }
      />
      <div className="rr-warn" style={{ marginBottom: 12 }}>
        <span>
          This records the blood bank workflow. It is not a validated transfusion system: antibody screening, the full crossmatch, the group rules for every component and the
          storage ranges need specialist and regulatory review before clinical use.
        </span>
      </div>
      {isLoading ? null : !canRead ? (
        <Card>
          <p className="muted" style={{ padding: 24, textAlign: 'center' }}>
            The blood bank is run by its officers and technicians. Ask your administrator for a blood bank role.
          </p>
        </Card>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            {(
              [
                ['units', 'Units'],
                ['storage', 'Storage'],
                ...(canAdminister || can('incident:review') ? [['haemovigilance', 'Haemovigilance']] : []),
              ] as Array<[typeof tab, string]>
            ).map(([k, label]) => (
              <button key={k} type="button" className={`btn btn-sm ${tab === k ? 'btn-primary' : 'btn-soft'}`} onClick={() => setTab(k)}>
                {label}
              </button>
            ))}
          </div>
          {tab === 'storage' ? <StorageTab canAdminister={canAdminister} canRecord={canAdminister || can('result:enter')} /> : null}
          {tab === 'haemovigilance' ? <HaemovigilanceTab /> : null}
          {tab === 'units' ? (
          <>
          <Card style={{ marginBottom: 16 }}>
            <div className="card-h">
              <h3>Ready to issue</h3>
              {stock.data?.expiringSoon ? <Badge variant="orange">{stock.data.expiringSoon} expiring within 3 days</Badge> : null}
            </div>
            <div style={{ padding: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {stock.data && stock.data.stock.length === 0 ? <span className="muted">Nothing available</span> : null}
              {(stock.data?.stock ?? []).map((s) => (
                <div key={`${s.bloodGroup}-${s.component}`} style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 10, minWidth: 110 }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{s.bloodGroup}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {COMPONENT_LABEL[s.component] ?? s.component}
                  </div>
                  <div style={{ fontWeight: 600 }}>
                    {s.units} unit{s.units === 1 ? '' : 's'}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {canAdminister ? (
            <Card style={{ marginBottom: 16 }}>
              <div className="card-h">
                <h3>Receive a unit</h3>
              </div>
              <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
                <div className="auth-field" style={{ width: 140 }}>
                  <label>Unit number</label>
                  <input className="input" value={form.unitNo} onChange={set('unitNo')} />
                </div>
                <div className="auth-field" style={{ width: 90 }}>
                  <label>Group</label>
                  <select className="input" value={form.bloodGroup} onChange={set('bloodGroup')}>
                    {GROUPS.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div className="auth-field" style={{ width: 170 }}>
                  <label>Component</label>
                  <select className="input" value={form.component} onChange={set('component')}>
                    {COMPONENTS.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="auth-field" style={{ width: 100 }}>
                  <label>Volume (ml)</label>
                  <input className="input" type="number" min={10} value={form.volumeMl} onChange={set('volumeMl')} />
                </div>
                <div className="auth-field" style={{ width: 210 }}>
                  <label>Collected</label>
                  <input className="input" type="datetime-local" value={form.collectedAt} onChange={set('collectedAt')} />
                </div>
                <div className="auth-field" style={{ flex: '1 1 180px' }}>
                  <label>Registered donor</label>
                  <select className="input" value={form.donorId} onChange={set('donorId')}>
                    <option value="">None / walk-in</option>
                    {(donors.data ?? []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.bloodGroup}
                      </option>
                    ))}
                  </select>
                </div>
                {!form.donorId ? (
                  <div className="auth-field" style={{ flex: '1 1 160px' }}>
                    <label>Donor name</label>
                    <input className="input" value={form.donorName} onChange={set('donorName')} />
                  </div>
                ) : null}
                <button type="button" className="btn btn-primary" disabled={!form.unitNo.trim() || !form.collectedAt || receive.isPending} onClick={() => receive.mutate()}>
                  Receive
                </button>
              </div>
            </Card>
          ) : null}

          <Card>
            <div className="card-h">
              <h3>Units</h3>
              <select className="input" style={{ width: 160 }} value={status} onChange={(e) => setStatus(e.target.value as Status | '')}>
                <option value="">All</option>
                {(['quarantine', 'available', 'reserved', 'issued', 'discarded', 'expired', 'processed'] as const).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ padding: 12, display: 'grid', gap: 8 }}>
              {units.data && units.data.length === 0 ? <p className="muted" style={{ textAlign: 'center', padding: 24 }}>No units</p> : null}
              {(units.data ?? []).map((u) => (
                <div
                  key={u.id}
                  style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', border: '1px solid var(--color-border)', borderRadius: 10 }}
                >
                  <div>
                    <strong>{u.bloodGroup}</strong> {COMPONENT_LABEL[u.component] ?? u.component} <span className="muted">· {u.unitNo} · {u.volumeMl} ml</span>
                    <div style={{ fontSize: 13, marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Badge variant={STATUS_BADGE[u.status]}>{u.status}</Badge>
                      <span className={u.expired ? undefined : 'muted'} style={u.expired ? { color: 'var(--color-danger, #c44)' } : undefined}>
                        {u.expired ? 'expired' : 'expires'} {when(u.expiresAt)}
                      </span>
                      {u.donorName ? <span className="muted">· donor {u.donorName}</span> : null}
                      {u.discardReason ? <span className="muted">· {u.discardReason}</span> : null}
                      {u.onHold ? <Badge variant="danger">on hold — cold chain</Badge> : null}
                      {u.fridge ? <span className="muted">· in {u.fridge.name}</span> : null}
                      {u.parentUnitId ? <span className="muted">· component</span> : null}
                    </div>
                  </div>
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === u.id ? null : u.id))}>
                    {open === u.id ? 'Hide' : 'Open'}
                  </button>
                  {open === u.id ? <UnitActions key={`${u.id}-${u.status}`} unit={u} can={can} /> : null}
                </div>
              ))}
            </div>
          </Card>
          </>
          ) : null}
        </>
      )}
    </Frame>
  );
}

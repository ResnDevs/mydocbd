import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../../lib/api';
import { downloadCsv } from '../../lib/csv';

/**
 * The blood bank's components, cold chain and haemovigilance views. The server
 * holds every rule (ranges, holds, who may decide); these only show and ask.
 */

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const KIND_LABEL: Record<string, string> = { red_cells: 'Red cells', platelets: 'Platelets', plasma: 'Plasma (frozen)' };
/** The fridge kind a component is kept in. */
export const KIND_FOR: Record<string, string> = { whole_blood: 'red_cells', packed_red_cells: 'red_cells', platelets: 'platelets', plasma: 'plasma', cryoprecipitate: 'plasma' };

type Fridge = {
  id: string;
  name: string;
  kind: string;
  location: string | null;
  active: boolean;
  range: { min: number; max: number };
  units: number;
  lastReading: { celsius: number; inRange: boolean; readAt: string; recordedByName: string } | null;
  readingDue: boolean;
};
type Hold = { id: string; unit: { id: string; unitNo: string; bloodGroup: string; component: string; status: string }; fridge: string; celsius: number; readAt: string; readingNote: string | null };

export const useFridges = (enabled: boolean) => useQuery({ queryKey: ['blood', 'fridges'], queryFn: async () => (await apiFetch<{ fridges: Fridge[] }>('/blood/fridges')).fridges, enabled });

const rangeText = (r: { min: number; max: number }) => (r.min <= -80 ? `${r.max} °C or colder` : `${r.min} to ${r.max} °C`);

function FridgeRow({ f, canRecord, canAdminister }: { f: Fridge; canRecord: boolean; canAdminister: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [celsius, setCelsius] = useState('');
  const [note, setNote] = useState('');
  const value = Number(celsius);
  const outOfRange = celsius !== '' && Number.isFinite(value) && (value < f.range.min || value > f.range.max);
  const read = useMutation({
    mutationFn: () => apiFetch<{ inRange: boolean; held: number }>(`/blood/fridges/${f.id}/readings`, { method: 'POST', body: JSON.stringify({ celsius: value, note: note.trim() || null }) }),
    onSuccess: (r) => {
      showToast(r.inRange ? 'Reading recorded' : `Out of range: ${r.held} unit${r.held === 1 ? '' : 's'} on hold, officers told`);
      setCelsius('');
      setNote('');
      void qc.invalidateQueries({ queryKey: ['blood'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not record the reading')),
  });
  const toggle = useMutation({
    mutationFn: () => apiFetch(`/blood/fridges/${f.id}`, { method: 'PATCH', body: JSON.stringify({ active: !f.active }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['blood', 'fridges'] }),
    onError: (e) => showToast(errorText(e, 'Could not change the fridge')),
  });
  return (
    <div style={{ padding: '10px 12px', border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: 6, opacity: f.active ? 1 : 0.6 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <strong>{f.name}</strong>
          <span className="muted" style={{ fontSize: 13 }}>
            {KIND_LABEL[f.kind] ?? f.kind} · {rangeText(f.range)}
            {f.location ? ` · ${f.location}` : ''} · {f.units} unit{f.units === 1 ? '' : 's'}
          </span>
          {!f.active ? <Badge>out of use</Badge> : null}
          {f.lastReading ? (
            <Badge variant={f.lastReading.inRange ? 'success' : 'danger'}>
              {f.lastReading.celsius} °C · {when(f.lastReading.readAt)}
            </Badge>
          ) : null}
          {f.readingDue ? <Badge variant="orange">reading due</Badge> : null}
        </div>
        {canAdminister ? (
          <button type="button" className="btn btn-ghost btn-sm" disabled={toggle.isPending} onClick={() => toggle.mutate()}>
            {f.active ? 'Take out of use' : 'Back in use'}
          </button>
        ) : null}
      </div>
      {canRecord && f.active ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ width: 110 }}>
            <label>Reading (°C)</label>
            <input className="input" type="number" step="0.1" value={celsius} onChange={(e) => setCelsius(e.target.value)} />
          </div>
          {outOfRange ? (
            <div className="auth-field" style={{ flex: '1 1 240px' }}>
              <label>Out of range — what was done</label>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Door found open; closed, alarm reset" />
            </div>
          ) : null}
          <button type="button" className={`btn btn-sm ${outOfRange ? 'btn-danger' : 'btn-primary'}`} disabled={celsius === '' || !Number.isFinite(value) || (outOfRange && note.trim().length < 3) || read.isPending} onClick={() => read.mutate()}>
            Record
          </button>
        </div>
      ) : null}
    </div>
  );
}

function HoldRow({ h, canAdminister }: { h: Hold; canAdminister: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const decide = useMutation({
    mutationFn: (decision: 'keep' | 'discard') => apiFetch(`/blood/holds/${h.id}/decide`, { method: 'POST', body: JSON.stringify({ decision, note: note.trim() }) }),
    onSuccess: (_d, decision) => {
      showToast(decision === 'keep' ? 'Unit kept' : 'Unit discarded');
      void qc.invalidateQueries({ queryKey: ['blood'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not decide')),
  });
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', padding: '8px 10px', border: '1px solid var(--color-border)', borderRadius: 10 }}>
      <div style={{ flex: '1 1 260px', fontSize: 13 }}>
        <strong>
          {h.unit.bloodGroup} {h.unit.component.replace(/_/g, ' ')}
        </strong>{' '}
        <span className="muted">
          · {h.unit.unitNo} · {h.unit.status}
        </span>
        <div className="muted">
          {h.fridge} read {h.celsius} °C at {when(h.readAt)}
          {h.readingNote ? ` — ${h.readingNote}` : ''}
        </div>
      </div>
      {canAdminister ? (
        <>
          <input className="input" style={{ flex: '1 1 200px' }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why (time out of range, probe check…)" />
          <button type="button" className="btn btn-soft btn-sm" disabled={note.trim().length < 3 || decide.isPending} onClick={() => decide.mutate('keep')}>
            Keep
          </button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={note.trim().length < 3 || decide.isPending} onClick={() => decide.mutate('discard')}>
            Discard
          </button>
        </>
      ) : null}
    </div>
  );
}

export function StorageTab({ canAdminister, canRecord }: { canAdminister: boolean; canRecord: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const fridges = useFridges(true);
  const holds = useQuery({ queryKey: ['blood', 'holds'], queryFn: async () => (await apiFetch<{ holds: Hold[] }>('/blood/holds')).holds });
  const [name, setName] = useState('');
  const [kind, setKind] = useState('red_cells');
  const [location, setLocation] = useState('');
  const add = useMutation({
    mutationFn: () => apiFetch('/blood/fridges', { method: 'POST', body: JSON.stringify({ name: name.trim(), kind, location: location.trim() || null }) }),
    onSuccess: () => {
      showToast('Fridge added');
      setName('');
      setLocation('');
      void qc.invalidateQueries({ queryKey: ['blood', 'fridges'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not add the fridge')),
  });
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {(holds.data ?? []).length ? (
        <Card>
          <div className="card-h">
            <h3>On hold after an out-of-range reading</h3>
            <Badge variant="danger">{holds.data!.length}</Badge>
          </div>
          <div style={{ padding: 12, display: 'grid', gap: 8 }}>
            {holds.data!.map((h) => (
              <HoldRow key={h.id} h={h} canAdminister={canAdminister} />
            ))}
          </div>
        </Card>
      ) : null}
      <Card>
        <div className="card-h">
          <h3>Fridges</h3>
        </div>
        <div style={{ padding: 12, display: 'grid', gap: 8 }}>
          {fridges.data && fridges.data.length === 0 ? <p className="muted">No fridges recorded yet</p> : null}
          {(fridges.data ?? []).map((f) => (
            <FridgeRow key={f.id} f={f} canRecord={canRecord} canAdminister={canAdminister} />
          ))}
          {canAdminister ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', paddingTop: 8, borderTop: '1px dashed var(--color-border)' }}>
              <div className="auth-field" style={{ flex: '1 1 160px' }}>
                <label>Name</label>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Blood fridge 1" />
              </div>
              <div className="auth-field" style={{ width: 170 }}>
                <label>Keeps</label>
                <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
                  {Object.entries(KIND_LABEL).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="auth-field" style={{ flex: '1 1 140px' }}>
                <label>Where</label>
                <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <button type="button" className="btn btn-soft btn-sm" disabled={!name.trim() || add.isPending} onClick={() => add.mutate()}>
                Add fridge
              </button>
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

type Report = {
  from: string;
  to: string;
  transfusions: number;
  reactions: number;
  ratePer100: number | null;
  byReaction: Array<{ key: string; count: number }>;
  byComponent: Array<{ key: string; count: number }>;
  rows: Array<{ incident: number | null; date: string; reaction: string; component: string; bloodGroup: string; unitNo: string; review: string; harm: string | null }>;
};

export function HaemovigilanceTab() {
  const today = new Date().toISOString().slice(0, 10);
  const [from, setFrom] = useState(new Date(Date.now() - 89 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(today);
  const q = useQuery({ queryKey: ['blood', 'haemovigilance', from, to], queryFn: () => apiFetch<Report>(`/blood/haemovigilance?from=${from}&to=${to}`), enabled: Boolean(from && to) });
  const r = q.data;
  return (
    <Card>
      <div className="card-h" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h3>Haemovigilance</h3>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <input className="input" style={{ width: 160 }} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
          <span className="muted">to</span>
          <input className="input" style={{ width: 160 }} type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          <button
            type="button"
            className="btn btn-soft btn-sm"
            disabled={!r || r.rows.length === 0}
            onClick={() => r && downloadCsv(`haemovigilance-${r.from}-to-${r.to}`, ['Incident', 'Date', 'Reaction', 'Component', 'Group', 'Unit', 'Review', 'Harm'], r.rows.map((x) => [x.incident, x.date, x.reaction, x.component, x.bloodGroup, x.unitNo, x.review, x.harm]))}
          >
            CSV
          </button>
        </div>
      </div>
      <div style={{ padding: 12, display: 'grid', gap: 12 }}>
        {q.isError ? <p className="muted">{errorText(q.error, 'Could not load the report')}</p> : null}
        {r ? (
          <>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {[
                ['Transfusions', r.transfusions],
                ['Reactions', r.reactions],
                ['Per 100 transfusions', r.ratePer100 ?? '—'],
              ].map(([l, v]) => (
                <div key={String(l)} style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 10, minWidth: 130 }}>
                  <div className="muted" style={{ fontSize: 12 }}>{l}</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 13 }}>
              <div>
                <div className="muted">By reaction</div>
                {r.byReaction.map((x) => (
                  <div key={x.key}>
                    {x.key}: {x.count}
                  </div>
                ))}
              </div>
              <div>
                <div className="muted">By component</div>
                {r.byComponent.map((x) => (
                  <div key={x.key}>
                    {x.key.replace(/_/g, ' ')}: {x.count}
                  </div>
                ))}
              </div>
            </div>
            {r.rows.length ? (
              <div style={{ overflowX: 'auto' }}>
                <table className="table" style={{ width: '100%', fontSize: 13 }}>
                  <thead>
                    <tr>
                      {['Incident', 'Date', 'Reaction', 'Component', 'Group', 'Unit', 'Review', 'Harm'].map((h) => (
                        <th key={h} style={{ textAlign: 'left' }}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.rows.map((x, i) => (
                      <tr key={i}>
                        <td>{x.incident ? `#${x.incident}` : '—'}</td>
                        <td>{x.date}</td>
                        <td>{x.reaction}</td>
                        <td>{x.component.replace(/_/g, ' ')}</td>
                        <td>{x.bloodGroup}</td>
                        <td>{x.unitNo}</td>
                        <td>{x.review}</td>
                        <td>{x.harm ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted">No reactions in this period</p>
            )}
          </>
        ) : null}
      </div>
    </Card>
  );
}

const SPLITS: Array<[string, string, number]> = [
  ['packed_red_cells', 'Red cells', 250],
  ['platelets', 'Platelets', 50],
  ['plasma', 'Plasma', 150],
  ['cryoprecipitate', 'Cryoprecipitate', 20],
];

/** Prepare components from a whole-blood unit. */
export function SplitForm({ unitId, unitNo, volumeMl }: { unitId: string; unitNo: string; volumeMl: number }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [rows, setRows] = useState(() => Object.fromEntries(SPLITS.map(([c, , v], i) => [c, { on: i < 3, unitNo: `${unitNo}-${['RC', 'PL', 'FP', 'CR'][i]}`, volumeMl: String(v) }])));
  const chosen = SPLITS.filter(([c]) => rows[c]!.on).map(([c]) => ({ component: c, unitNo: rows[c]!.unitNo.trim(), volumeMl: Number(rows[c]!.volumeMl) }));
  const total = chosen.reduce((t, c) => t + (c.volumeMl || 0), 0);
  const split = useMutation({
    mutationFn: () => apiFetch(`/blood/units/${unitId}/split`, { method: 'POST', body: JSON.stringify({ components: chosen }) }),
    onSuccess: () => {
      showToast('Components prepared');
      void qc.invalidateQueries({ queryKey: ['blood'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not split the unit')),
  });
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div className="muted" style={{ fontSize: 12 }}>Prepare components ({total} of {volumeMl} ml)</div>
      {SPLITS.map(([c, label]) => (
        <div key={c} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', width: 140 }}>
            <input type="checkbox" checked={rows[c]!.on} onChange={(e) => setRows((r) => ({ ...r, [c]: { ...r[c]!, on: e.target.checked } }))} />
            {label}
          </label>
          <input className="input" style={{ width: 160 }} value={rows[c]!.unitNo} disabled={!rows[c]!.on} onChange={(e) => setRows((r) => ({ ...r, [c]: { ...r[c]!, unitNo: e.target.value } }))} aria-label={`${label} unit number`} />
          <input className="input" style={{ width: 90 }} type="number" min={10} value={rows[c]!.volumeMl} disabled={!rows[c]!.on} onChange={(e) => setRows((r) => ({ ...r, [c]: { ...r[c]!, volumeMl: e.target.value } }))} aria-label={`${label} volume`} />
          <span className="muted">ml</span>
        </div>
      ))}
      <div>
        <button type="button" className="btn btn-soft btn-sm" disabled={chosen.length === 0 || total > volumeMl || chosen.some((c) => !c.unitNo || !(c.volumeMl >= 10)) || split.isPending} onClick={() => split.mutate()}>
          Split into {chosen.length} component{chosen.length === 1 ? '' : 's'}
        </button>
      </div>
    </div>
  );
}

/** Put a unit in a fridge of its kind. */
export function StoreForm({ unitId, component, current }: { unitId: string; component: string; current: string | null }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const fridges = useFridges(true);
  const fit = (fridges.data ?? []).filter((f) => f.active && f.kind === KIND_FOR[component]);
  const [fridgeId, setFridgeId] = useState(current ?? '');
  const store = useMutation({
    mutationFn: () => apiFetch(`/blood/units/${unitId}/store`, { method: 'POST', body: JSON.stringify({ fridgeId }) }),
    onSuccess: () => {
      showToast('Stored');
      void qc.invalidateQueries({ queryKey: ['blood'] });
    },
    onError: (e) => showToast(errorText(e, 'Could not store the unit')),
  });
  if (fridges.data && fit.length === 0) return <span className="muted">No {KIND_LABEL[KIND_FOR[component] ?? '']?.toLowerCase() ?? ''} fridge recorded</span>;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
      <div className="auth-field" style={{ flex: '1 1 200px' }}>
        <label>Stored in</label>
        <select className="input" value={fridgeId} onChange={(e) => setFridgeId(e.target.value)}>
          <option value="">Choose a fridge…</option>
          {fit.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="btn btn-soft btn-sm" disabled={!fridgeId || fridgeId === current || store.isPending} onClick={() => store.mutate()}>
        Store
      </button>
    </div>
  );
}

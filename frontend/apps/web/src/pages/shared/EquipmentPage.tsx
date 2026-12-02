import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';
import { ContractsTab, DowntimeTab, ItemContracts, WorkOrdersTab, type Contract } from './EquipmentExtras';

type Equipment = {
  id: string;
  name: string;
  category: string;
  serialNo: string | null;
  location: string | null;
  status: 'in_service' | 'under_maintenance' | 'out_of_service' | 'retired';
  nextServiceDue: string | null;
  lastServiceAt: string | null;
  warrantyUntil: string | null;
  serviceIntervalDays: number | null;
  serviceOverdue: boolean;
  underWarranty: boolean;
};

type Part = { item: string; unit: string | null; quantity: number; costBdt: number };
type Detail = Equipment & {
  records: Array<{ id: string; kind: string; performedAt: string; performedBy: string | null; costBdt: number | null; notes: string | null; parts: Part[] }>;
  contracts: Contract[];
};
type Shelf = { id: string; name: string; unit: string | null; quantity: number };

const STATUS_LABEL: Record<Equipment['status'], string> = {
  in_service: 'In service',
  under_maintenance: 'Under maintenance',
  out_of_service: 'Out of service',
  retired: 'Retired',
};
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

type Portal = 'admin' | 'desk' | 'org';
function Frame({ portal, children }: { portal: Portal; children: ReactNode }) {
  if (portal === 'admin') return <AdminPortal activePage="equipment" title="Equipment">{children}</AdminPortal>;
  if (portal === 'org') return <OrgPortal activePage="equipment" title="Equipment">{children}</OrgPortal>;
  return <AssistantPortal activePage="equipment" title="Equipment">{children}</AssistantPortal>;
}

/** One item's history, and the engineer's service form. */
function EquipmentDetail({ id, canService }: { id: string; canService: boolean }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [kind, setKind] = useState('preventive');
  const [performedBy, setPerformedBy] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  const [fixed, setFixed] = useState(true);
  const [parts, setParts] = useState<Array<{ itemId: string; quantity: number }>>([]);
  const [partId, setPartId] = useState('');
  const [partQty, setPartQty] = useState('1');

  const detail = useQuery({ queryKey: ['equipment', id], queryFn: () => apiFetch<Detail>(`/equipment/${id}`) });
  // Engineers fit parts from the shelf; the list is theirs to read (equipment:administer).
  const shelf = useQuery({ queryKey: ['equipment', 'parts'], queryFn: async () => (await apiFetch<{ items: Shelf[] }>('/equipment/parts')).items, enabled: canService });
  const shelfName = (itemId: string) => shelf.data?.find((i) => i.id === itemId)?.name ?? itemId;
  const service = useMutation({
    mutationFn: () =>
      apiFetch(`/equipment/${id}/service`, {
        method: 'POST',
        body: JSON.stringify({
          kind,
          performedBy: performedBy.trim() || null,
          costBdt: cost ? Number(cost) : null,
          notes: notes.trim() || null,
          returnToService: fixed,
          parts,
        }),
      }),
    onSuccess: () => {
      showToast('Service recorded');
      setPerformedBy('');
      setCost('');
      setNotes('');
      setParts([]);
      void qc.invalidateQueries({ queryKey: ['equipment'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not record service'),
  });

  return (
    <div style={{ flexBasis: '100%', display: 'grid', gap: 12, paddingTop: 8, borderTop: '1px dashed var(--color-border)' }}>
      {canService && detail.data?.status !== 'retired' ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
          <div className="auth-field" style={{ width: 150 }}>
            <label>Service</label>
            <select className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="preventive">Preventive</option>
              <option value="repair">Repair</option>
              <option value="calibration">Calibration</option>
              <option value="inspection">Inspection</option>
            </select>
          </div>
          <div className="auth-field" style={{ flex: '1 1 140px' }}>
            <label>Done by</label>
            <input className="input" value={performedBy} onChange={(e) => setPerformedBy(e.target.value)} placeholder="Technician or vendor" />
          </div>
          <div className="auth-field" style={{ width: 110 }}>
            <label>Cost (৳)</label>
            <input className="input" type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} />
          </div>
          <div className="auth-field" style={{ flex: '1 1 200px' }}>
            <label>Notes</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {detail.data && detail.data.status !== 'in_service' ? (
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
              <input type="checkbox" checked={fixed} onChange={(e) => setFixed(e.target.checked)} />
              Back in service
            </label>
          ) : null}
          <button type="button" className="btn btn-primary btn-sm" disabled={service.isPending} onClick={() => service.mutate()}>
            Record service
          </button>
          <div style={{ flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
            <div className="auth-field" style={{ flex: '1 1 200px' }}>
              <label>Spare part from stock</label>
              <select className="input" value={partId} onChange={(e) => setPartId(e.target.value)}>
                <option value="">Choose a part</option>
                {(shelf.data ?? []).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.quantity}
                    {i.unit ? ` ${i.unit}` : ''} on the shelf)
                  </option>
                ))}
              </select>
            </div>
            <div className="auth-field" style={{ width: 80 }}>
              <label>Qty</label>
              <input className="input" type="number" min={1} value={partQty} onChange={(e) => setPartQty(e.target.value)} />
            </div>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={!partId || !(Number(partQty) >= 1)}
              onClick={() => {
                setParts((p) => [...p, { itemId: partId, quantity: Number(partQty) }]);
                setPartId('');
                setPartQty('1');
              }}
            >
              Add part
            </button>
            {parts.map((p, i) => (
              <span key={`${p.itemId}-${i}`} style={{ fontSize: 13, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                {shelfName(p.itemId)} × {p.quantity}
                <button type="button" className="btn btn-ghost btn-sm" aria-label="Remove part" onClick={() => setParts((all) => all.filter((_, j) => j !== i))}>
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {detail.data ? <ItemContracts equipmentId={id} contracts={detail.data.contracts ?? []} canAdminister={canService} retired={detail.data.status === 'retired'} /> : null}
      <div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>History</div>
        <div style={{ display: 'grid', gap: 6, fontSize: 12 }}>
          {(detail.data?.records ?? []).map((r) => (
            <div key={r.id}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <span className="muted" style={{ minWidth: 90 }}>{day(r.performedAt)}</span>
                <span style={{ minWidth: 80, color: r.kind === 'fault' ? 'var(--color-danger, #c44)' : undefined }}>{r.kind}</span>
                {r.performedBy ? <span className="muted">{r.performedBy}</span> : null}
                {r.costBdt ? <span className="muted">৳{r.costBdt.toLocaleString('en-BD')}</span> : null}
              </div>
              {r.notes ? <div className="muted" style={{ paddingLeft: 12 }}>{r.notes}</div> : null}
              {r.parts?.length ? (
                <div className="muted" style={{ paddingLeft: 12 }}>
                  Parts: {r.parts.map((p) => `${p.item} × ${p.quantity}${p.costBdt ? ` (৳${p.costBdt.toLocaleString('en-BD')})` : ''}`).join(', ')}
                </div>
              ) : null}
            </div>
          ))}
          {detail.data && detail.data.records.length === 0 ? <span className="muted">Nothing recorded yet</span> : null}
        </div>
      </div>
    </div>
  );
}

export default function EquipmentPage({ portal }: { portal: Portal }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { can } = useMyPermissions();
  const canAdminister = can('equipment:administer');
  const [tab, setTab] = useState<'items' | 'contracts' | 'work' | 'downtime'>('items');
  const [filter, setFilter] = useState<'all' | 'due'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [interval, setServiceInterval] = useState('');

  const list = useQuery({
    queryKey: ['equipment', filter],
    queryFn: () =>
      apiFetch<{ items: Equipment[]; overdue: number; outOfService: number }>(`/equipment${filter === 'due' ? '?dueWithinDays=30' : ''}`),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/equipment', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category: category.trim() || undefined,
          location: location.trim() || null,
          serviceIntervalDays: interval ? Number(interval) : null,
        }),
      }),
    onSuccess: () => {
      showToast('Equipment added');
      setName('');
      setCategory('');
      setLocation('');
      setServiceInterval('');
      void qc.invalidateQueries({ queryKey: ['equipment'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not add'),
  });

  const fault = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      apiFetch(`/equipment/${id}/faults`, { method: 'POST', body: JSON.stringify({ notes }) }),
    onSuccess: () => {
      showToast('Fault reported — taken out of service');
      void qc.invalidateQueries({ queryKey: ['equipment'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not report'),
  });

  const items = list.data?.items ?? [];

  return (
    <Frame portal={portal}>
      <PageHeader
        title="Equipment"
        subtitle={
          list.data
            ? `${list.data.overdue} overdue for service · ${list.data.outOfService} out of service`
            : 'Service schedule, faults and repairs'
        }
        actions={
          tab === 'items' ? (
            <button type="button" className={`btn btn-sm ${filter === 'due' ? 'btn-primary' : 'btn-soft'}`} onClick={() => setFilter((f) => (f === 'due' ? 'all' : 'due'))}>
              {filter === 'due' ? 'Showing service due in 30 days' : 'Service due'}
            </button>
          ) : null
        }
      />

      <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {(
          [
            ['items', 'Equipment'],
            ['contracts', 'Contracts'],
            ['work', 'Work orders'],
            ['downtime', 'Downtime'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" className={`btn btn-sm ${tab === k ? 'btn-primary' : 'btn-soft'}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'contracts' ? <ContractsTab canAdminister={canAdminister} /> : null}
      {tab === 'work' ? <WorkOrdersTab canAdminister={canAdminister} equipment={items.filter((e) => e.status !== 'retired').map((e) => ({ id: e.id, name: e.name }))} /> : null}
      {tab === 'downtime' ? <DowntimeTab /> : null}

      {tab === 'items' && canAdminister ? (
        <Card style={{ marginBottom: 16 }}>
          <div className="card-h">
            <h3>Add equipment</h3>
          </div>
          <div style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
            <div className="auth-field" style={{ flex: '1 1 180px' }}>
              <label>Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Autoclave A-2" />
            </div>
            <div className="auth-field" style={{ flex: '1 1 120px' }}>
              <label>Category</label>
              <input className="input" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Sterilisation" />
            </div>
            <div className="auth-field" style={{ flex: '1 1 120px' }}>
              <label>Location</label>
              <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="CSSD" />
            </div>
            <div className="auth-field" style={{ width: 130 }}>
              <label>Service every (days)</label>
              <input className="input" type="number" min={1} value={interval} onChange={(e) => setServiceInterval(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary" disabled={!name.trim() || create.isPending} onClick={() => create.mutate()}>
              Add
            </button>
          </div>
        </Card>
      ) : null}

      {tab === 'items' ? (
        <Card>
          <div style={{ padding: 12 }}>
          {list.isLoading ? (
            <p className="muted">Loading…</p>
          ) : items.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 32 }}>
              {filter === 'due' ? 'Nothing due for service in the next 30 days' : 'No equipment recorded yet'}
            </p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {items.map((e) => (
                <div
                  key={e.id}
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
                    <strong>{e.name}</strong>
                    <span className="muted">
                      {' '}
                      · {e.category}
                      {e.location ? ` · ${e.location}` : ''}
                    </span>
                    <div style={{ fontSize: 13, marginTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Badge variant={e.status === 'in_service' ? undefined : 'danger'}>{STATUS_LABEL[e.status]}</Badge>
                      {e.nextServiceDue ? (
                        <span className={e.serviceOverdue ? undefined : 'muted'} style={e.serviceOverdue ? { color: 'var(--color-danger, #c44)' } : undefined}>
                          {e.serviceOverdue ? 'Service overdue since' : 'Next service'} {day(e.nextServiceDue)}
                        </span>
                      ) : (
                        <span className="muted">No service schedule</span>
                      )}
                      {e.underWarranty && e.warrantyUntil ? <span className="muted">· warranty to {day(e.warrantyUntil)}</span> : null}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => setOpen((v) => (v === e.id ? null : e.id))}>
                      {open === e.id ? 'Hide' : canAdminister ? 'Service & history' : 'History'}
                    </button>
                    {e.status === 'in_service' ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const notes = window.prompt(`What is wrong with ${e.name}?`);
                          if (notes && notes.trim().length >= 3) fault.mutate({ id: e.id, notes: notes.trim() });
                        }}
                      >
                        Report fault
                      </button>
                    ) : null}
                  </div>
                  {open === e.id ? <EquipmentDetail id={e.id} canService={canAdminister} /> : null}
                </div>
              ))}
            </div>
          )}
          </div>
        </Card>
      ) : null}
    </Frame>
  );
}

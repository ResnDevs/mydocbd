import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { usePatchChamber } from '../../hooks/clinical';
import { apiFetch } from '../../lib/api';

interface ChamberRow {
  id: string;
  name: string;
  city: string;
  address: string;
  schedule: string;
  doctorName: string | null;
}

export default function ChambersPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const patchChamber = usePatchChamber();
  const [open, setOpen] = useState(false);
  const [editChamber, setEditChamber] = useState<ChamberRow | null>(null);
  const [form, setForm] = useState({ name: '', city: 'Dhaka', address: '', schedule: 'Sat–Thu 9:00–21:00' });

  const { data: chambers = [], isLoading, error, refetch } = useQuery({
    queryKey: ['admin-chambers'],
    queryFn: () => apiFetch<ChamberRow[]>('/admin/chambers'),
  });

  const create = useMutation({
    mutationFn: () => apiFetch('/admin/chambers', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-chambers'] });
      setOpen(false);
      setForm({ name: '', city: 'Dhaka', address: '', schedule: 'Sat–Thu 9:00–21:00' });
      showToast('Chamber created');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const openEdit = (c: ChamberRow) => {
    setForm({ name: c.name, city: c.city, address: c.address, schedule: c.schedule });
    setEditChamber(c);
  };

  const saveEdit = () => {
    if (!editChamber) return;
    patchChamber.mutate(
      { id: editChamber.id, body: form },
      {
        onSuccess: () => {
          setEditChamber(null);
          showToast('Chamber updated');
        },
        onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
      },
    );
  };

  const Shell = portal === 'org' ? OrgPortal : AdminPortal;

  return (
    <Shell activePage="chambers" title="Chambers">
      <PageHeader
        title="Chambers &amp; branches"
        subtitle={`${chambers.length} location${chambers.length === 1 ? '' : 's'}`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
            + Add chamber
          </button>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div className="grid-3">
          {chambers.map((c) => (
            <Card key={c.id}>
              <div style={{ padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                  <h3 style={{ fontSize: 15 }}>{c.name}</h3>
                  <Badge variant="success">Active</Badge>
                </div>
                <p style={{ fontSize: 13, color: 'var(--color-muted)', margin: '0 0 12px' }}>
                  {c.address} · {c.city}
                </p>
                <p style={{ fontSize: 13 }}>
                  <b>Hours:</b> {c.schedule}
                </p>
                {c.doctorName && (
                  <p style={{ fontSize: 13 }}>
                    <b>Doctor:</b> {c.doctorName}
                  </p>
                )}
                <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 12 }} onClick={() => openEdit(c)}>
                  Edit
                </button>
              </div>
            </Card>
          ))}
        </div>
      </PageState>

      {editChamber && (
        <div className="modal-overlay" role="presentation" onClick={() => setEditChamber(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit chamber</h3>
            <div className="auth-field">
              <label>Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>City</label>
              <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Address</label>
              <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Schedule</label>
              <input className="input" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditChamber(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={patchChamber.isPending} onClick={saveEdit}>Save</button>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div className="modal-overlay" role="presentation" onClick={() => setOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add chamber</h3>
            <div className="auth-field">
              <label>Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>City</label>
              <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Address</label>
              <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Schedule</label>
              <input className="input" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>
                Create chamber
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { usePatchChamber } from '../../hooks/clinical';
import { apiFetch } from '../../lib/api';
import { setChamberId, useChamberId } from './hooks';

export default function BackendChambersPage() {
  const { chambers, chamberId } = useChamberId();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const patchChamber = usePatchChamber();
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', city: '', address: '', schedule: '' });

  const create = async () => {
    try {
      await apiFetch('/admin/chambers', { method: 'POST', body: JSON.stringify(form) });
      qc.invalidateQueries({ queryKey: ['chambers'] });
      setShowForm(false);
      setForm({ name: '', city: '', address: '', schedule: '' });
      showToast('Chamber created');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const openEdit = (c: { id: string; name: string; city: string; address: string; schedule: string }) => {
    setForm({ name: c.name, city: c.city, address: c.address, schedule: c.schedule });
    setEditId(c.id);
    setShowForm(false);
  };

  const saveEdit = () => {
    if (!editId) return;
    patchChamber.mutate(
      { id: editId, body: form },
      {
        onSuccess: () => {
          setEditId(null);
          setForm({ name: '', city: '', address: '', schedule: '' });
          showToast('Chamber updated');
        },
        onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
      },
    );
  };

  return (
    <BackendPortal activePage="chambers" title="Chambers">
      <PageHeader
        title="Chambers & branches"
        subtitle="Create and manage clinic locations"
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setShowForm(true); setEditId(null); }}>
            Add chamber
          </button>
        }
      />
      {(showForm || editId) && (
        <div style={{ marginBottom: 16 }}>
          <Card>
            <div className="card-h"><h3>{editId ? 'Edit chamber' : 'New chamber'}</h3></div>
            <div style={{ padding: 20, display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
              <input className="input" placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="input" placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              <input className="input" placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} style={{ gridColumn: '1 / -1' }} />
              <input className="input" placeholder="Schedule" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} style={{ gridColumn: '1 / -1' }} />
              <button type="button" className="btn btn-primary" onClick={editId ? saveEdit : create} disabled={patchChamber.isPending}>
                {editId ? 'Save' : 'Create'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => { setShowForm(false); setEditId(null); }}>Cancel</button>
            </div>
          </Card>
        </div>
      )}
      <div className="grid-3">
        {chambers.map((c) => (
          <Card key={c.id}>
            <div className="card-h">
              <h3>{c.name}</h3>
              {chamberId === c.id && <span className="badge b-mint">Active queue</span>}
            </div>
            <div style={{ padding: 20, fontSize: 14 }}>
              <p className="muted">{c.city} · {c.address}</p>
              <p style={{ marginTop: 8 }}>{c.schedule}</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => {
                    setChamberId(c.id);
                    window.location.reload();
                  }}
                >
                  Use for queue
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(c)}>Edit</button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </BackendPortal>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useModal, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { AddDoctorModal, type AddDoctorFormData } from '../../components/AddDoctorModal';
import { useAdminDoctors, useCreateDoctor, useDeactivateDoctor, useUpdateDoctor } from '../../hooks/clinical';
import { apiFetch } from '../../lib/api';
import { useDoctors } from './hooks';

type DoctorSubscription = {
  status: string;
  active: boolean;
  planId?: string | null;
  planName: string | null;
  renewsAt: string | null;
  note: string | null;
};

export default function BackendDoctorsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editDoctor, setEditDoctor] = useState<{ id: string; name: string; spec: string; bmdc: string; active: boolean } | null>(null);
  const [editForm, setEditForm] = useState({ name: '', spec: '', bmdc: '' });
  const { data: doctors = [], isLoading, refetch } = useDoctors();
  const { refetch: refetchAdmin } = useAdminDoctors();
  const createDoctor = useCreateDoctor();
  const updateDoctor = useUpdateDoctor();
  const deactivateDoctor = useDeactivateDoctor();
  const { showToast } = useToast();
  const { confirm } = useModal();
  const qc = useQueryClient();
  const [subDoctor, setSubDoctor] = useState<{ id: string; name: string } | null>(null);
  const [subForm, setSubForm] = useState({ status: 'active', planId: '', renewsAt: '', note: '' });
  const { data: plans = [] } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: () => apiFetch<Array<{ id: string; name: string; priceBdt: number }>>('/platform/plans').catch(() =>
      apiFetch<Array<{ id: string; name: string; priceBdt: number }>>('/billing/plans'),
    ),
  });

  const subMutation = useMutation({
    mutationFn: (payload: { id: string; body: Record<string, unknown> }) =>
      apiFetch(`/admin/doctors/${payload.id}/subscription`, { method: 'PATCH', body: JSON.stringify(payload.body) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['backend-doctors'] });
      setSubDoctor(null);
      showToast('Subscription updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  type DoctorRow = {
    id: string;
    name: string;
    spec: string;
    bmdc: string | null;
    chambers: Array<{ name: string }>;
    assistantCount: number;
    active: boolean;
    phone: string;
    subscription: DoctorSubscription;
  };

  const handleAdd = async (data: AddDoctorFormData) => {
    try {
      await createDoctor.mutateAsync({
        name: data.name,
        phone: data.phone,
        email: data.email || undefined,
        password: data.password,
        specialty: data.specialty,
        bmdc: data.bmdc || undefined,
      });
      setModalOpen(false);
      showToast(`${data.name} added as doctor`);
      void refetch();
      void refetchAdmin();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not add doctor');
    }
  };

  const openEdit = (d: DoctorRow) => {
    setEditForm({ name: d.name, spec: d.spec, bmdc: d.bmdc ?? '' });
    setEditDoctor({ id: d.id, name: d.name, spec: d.spec, bmdc: d.bmdc ?? '', active: d.active });
  };

  const handleSaveEdit = async () => {
    if (!editDoctor) return;
    try {
      await updateDoctor.mutateAsync({
        id: editDoctor.id,
        name: editForm.name,
        spec: editForm.spec,
        bmdc: editForm.bmdc || undefined,
      });
      setEditDoctor(null);
      showToast('Doctor updated');
      void refetch();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const openSub = (d: DoctorRow) => {
    setSubForm({
      status: d.subscription.status === 'none' ? 'active' : d.subscription.status,
      planId: d.subscription.planId ?? '',
      renewsAt: d.subscription.renewsAt?.slice(0, 10) ?? '',
      note: d.subscription.note ?? '',
    });
    setSubDoctor({ id: d.id, name: d.name });
  };

  const saveSub = () => {
    if (!subDoctor) return;
    subMutation.mutate({
      id: subDoctor.id,
      body: {
        status: subForm.status,
        planId: subForm.planId || null,
        renewsAt: subForm.renewsAt || null,
        note: subForm.note || null,
      },
    });
  };

  const handleDeactivate = async (d: DoctorRow) => {
    if (!d.active) return;
    const ok = await confirm({
      title: 'Deactivate doctor',
      body: `Deactivate ${d.name}? They will no longer be able to log in.`,
      confirmLabel: 'Deactivate',
    });
    if (!ok) return;
    try {
      await deactivateDoctor.mutateAsync(d.id);
      showToast(`${d.name} deactivated`);
      void refetch();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not deactivate');
    }
  };

  return (
    <BackendPortal activePage="doctors" title="Doctors">
      <PageHeader
        title="Doctors"
        subtitle="All doctor profiles in this organization"
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
            + Add doctor
          </button>
        }
      />
      <Card>
        <div className="card-h"><h3>Doctor directory</h3><Badge>{doctors.length}</Badge></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Name</th><th>Specialty</th><th>BMDC</th><th>Chambers</th><th>Assistants</th><th>Status</th><th>Subscription</th><th></th></tr>
              </thead>
              <tbody>
                {(doctors as DoctorRow[]).map((d) => (
                  <tr key={d.id}>
                    <td><div>{d.name}</div><div className="muted" style={{ fontSize: 12 }}>{d.phone}</div></td>
                    <td>{d.spec}</td>
                    <td>{d.bmdc ?? '—'}</td>
                    <td>{d.chambers.map((c) => c.name).join(', ') || '—'}</td>
                    <td>{d.assistantCount}</td>
                    <td><Badge>{d.active ? 'Active' : 'Inactive'}</Badge></td>
                    <td>
                      <Badge variant={d.subscription.active ? 'success' : 'orange'}>{d.subscription.status}</Badge>
                      {d.subscription.planName && <span className="muted" style={{ marginLeft: 6, fontSize: 12 }}>{d.subscription.planName}</span>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openSub(d)}>Subscription</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(d)}>Edit</button>
                      {d.active && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void handleDeactivate(d)}>Deactivate</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <AddDoctorModal open={modalOpen} onClose={() => setModalOpen(false)} onSubmit={(d) => void handleAdd(d)} loading={createDoctor.isPending} />

      {subDoctor && (
        <div className="modal-overlay" role="presentation" onClick={() => setSubDoctor(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Subscription — {subDoctor.name}</h3>
            <p className="muted" style={{ fontSize: 12.5, marginTop: -4 }}>
              Grant or revoke this doctor’s access. An inactive subscription blocks prescribing.
            </p>
            <div className="auth-field">
              <label>Status</label>
              <select className="input" value={subForm.status} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })}>
                <option value="active">active — full access</option>
                <option value="trialing">trialing — full access</option>
                <option value="past_due">past_due — blocked</option>
                <option value="cancelled">cancelled — blocked</option>
              </select>
            </div>
            <div className="auth-field">
              <label>Plan</label>
              <select className="input" value={subForm.planId} onChange={(e) => setSubForm({ ...subForm, planId: e.target.value })}>
                <option value="">No plan</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · ৳{p.priceBdt.toLocaleString()}/mo
                  </option>
                ))}
              </select>
            </div>
            <div className="auth-field">
              <label>Renews / valid until (optional)</label>
              <input type="date" className="input" value={subForm.renewsAt} onChange={(e) => setSubForm({ ...subForm, renewsAt: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Note (e.g. offline payment receipt)</label>
              <input className="input" value={subForm.note} placeholder="Paid 5000 BDT cash, receipt #123" onChange={(e) => setSubForm({ ...subForm, note: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setSubDoctor(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={subMutation.isPending} onClick={saveSub}>Save</button>
            </div>
          </div>
        </div>
      )}

      {editDoctor && (
        <div className="modal-overlay" role="presentation" onClick={() => setEditDoctor(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit doctor</h3>
            <div className="auth-field">
              <label>Name</label>
              <input className="input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Specialty</label>
              <input className="input" value={editForm.spec} onChange={(e) => setEditForm({ ...editForm, spec: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>BMDC</label>
              <input className="input" value={editForm.bmdc} onChange={(e) => setEditForm({ ...editForm, bmdc: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditDoctor(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={updateDoctor.isPending} onClick={() => void handleSaveEdit()}>Save</button>
            </div>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}

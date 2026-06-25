import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type OrgRow = {
  id: string;
  name: string;
  slug: string;
  supportPhone?: string | null;
  counts: { users: number; patients: number; chambers: number };
  subscription: { planId: string; status: string; plan: string; renewsAt: string | null; note?: string | null } | null;
  createdAt: string;
};

type Plan = { id: string; name: string; priceBdt: number; active: boolean };

export default function OrganizationsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editOrg, setEditOrg] = useState<OrgRow | null>(null);
  const [subOrg, setSubOrg] = useState<OrgRow | null>(null);
  const emptyAdd = {
    name: '',
    supportPhone: '',
    seatLimit: '100',
    pricePerSeatBdt: '2000',
    ownerName: '',
    ownerPhone: '',
    ownerEmail: '',
    ownerPassword: '',
  };
  const [addForm, setAddForm] = useState(emptyAdd);
  const [editForm, setEditForm] = useState({ name: '', slug: '', supportPhone: '' });
  const [subForm, setSubForm] = useState({ planId: '', status: 'trialing', renewsAt: '', note: '' });

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-organizations'],
    queryFn: () => apiFetch<OrgRow[]>('/platform/organizations'),
  });

  const { data: plans = [] } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: () => apiFetch<Plan[]>('/platform/plans'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/platform/organizations', {
        method: 'POST',
        body: JSON.stringify({
          name: addForm.name.trim(),
          supportPhone: addForm.supportPhone.trim() || undefined,
          seatLimit: Number(addForm.seatLimit) || 100,
          pricePerSeatBdt: Number(addForm.pricePerSeatBdt) || 0,
          owner: {
            name: addForm.ownerName.trim(),
            phone: addForm.ownerPhone.trim(),
            password: addForm.ownerPassword,
            email: addForm.ownerEmail.trim() || undefined,
          },
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-organizations'] });
      setAddOpen(false);
      setAddForm(emptyAdd);
      showToast('Organization + owner created');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const addValid =
    addForm.name.trim().length >= 2 &&
    addForm.ownerName.trim().length >= 2 &&
    addForm.ownerPhone.trim().length >= 6 &&
    addForm.ownerPassword.length >= 6;

  const update = useMutation({
    mutationFn: () =>
      apiFetch(`/platform/organizations/${editOrg!.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-organizations'] });
      setEditOrg(null);
      showToast('Organization updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const remove = useMutation({
    mutationFn: (o: OrgRow) =>
      apiFetch(`/platform/organizations/${o.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm: o.slug }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-organizations'] });
      showToast('Organization deleted');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const updateSub = useMutation({
    mutationFn: () =>
      apiFetch(`/platform/organizations/${subOrg!.id}/subscription`, {
        method: 'PATCH',
        body: JSON.stringify({
          planId: subForm.planId,
          status: subForm.status,
          renewsAt: subForm.renewsAt || null,
          note: subForm.note || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-organizations'] });
      setSubOrg(null);
      showToast('Subscription updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const openEdit = (o: OrgRow) => {
    setEditForm({ name: o.name, slug: o.slug, supportPhone: o.supportPhone ?? '' });
    setEditOrg(o);
  };

  const openSub = (o: OrgRow) => {
    setSubForm({
      planId: o.subscription?.planId ?? plans[0]?.id ?? '',
      status: o.subscription?.status ?? 'trialing',
      renewsAt: o.subscription?.renewsAt?.slice(0, 10) ?? '',
      note: o.subscription?.note ?? '',
    });
    setSubOrg(o);
  };

  return (
    <BackendPortal activePage="organizations" title="Organizations">
      <PageHeader
        title="Organizations"
        subtitle="Clinics and diagnostic centers on the platform"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            + Add organization
          </button>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left' }}>Name</th>
                <th>Slug</th>
                <th>Users</th>
                <th>Patients</th>
                <th>Chambers</th>
                <th>Subscription</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.map((o) => (
                <tr key={o.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ padding: '14px 20px', fontWeight: 600 }}>{o.name}</td>
                  <td className="muted">{o.slug}</td>
                  <td>{o.counts.users}</td>
                  <td>{o.counts.patients}</td>
                  <td>{o.counts.chambers}</td>
                  <td>
                    <Badge variant={o.subscription?.status === 'active' ? 'success' : 'yellow'}>
                      {o.subscription?.status ?? 'none'}
                    </Badge>
                    {o.subscription?.plan && <span className="muted" style={{ marginLeft: 6, fontSize: 12 }}>{o.subscription.plan}</span>}
                  </td>
                  <td style={{ padding: '14px 20px', whiteSpace: 'nowrap' }}>
                    <Link to={`/backend/organizations/${o.id}`} className="btn btn-primary btn-sm">Manage</Link>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(o)}>Edit</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openSub(o)}>Subscription</button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--color-danger)' }}
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`Delete "${o.name}"? Type the slug in the next prompt.`)) {
                          const typed = window.prompt(`Type slug to confirm: ${o.slug}`);
                          if (typed === o.slug) remove.mutate(o);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </PageState>

      {addOpen && (
        <div className="modal-overlay" role="presentation" onClick={() => setAddOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>New organization</h3>
            <div className="auth-field">
              <label>Clinic / group name</label>
              <input className="input" value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} placeholder="e.g. Popular Diagnostics Group" />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <div className="auth-field" style={{ flex: 1 }}>
                <label>Doctor seats</label>
                <input className="input" type="number" value={addForm.seatLimit} onChange={(e) => setAddForm({ ...addForm, seatLimit: e.target.value })} />
              </div>
              <div className="auth-field" style={{ flex: 1 }}>
                <label>Price / doctor (৳/mo)</label>
                <input className="input" type="number" value={addForm.pricePerSeatBdt} onChange={(e) => setAddForm({ ...addForm, pricePerSeatBdt: e.target.value })} />
              </div>
            </div>
            <div className="auth-field">
              <label>Support phone (optional)</label>
              <input className="input" value={addForm.supportPhone} onChange={(e) => setAddForm({ ...addForm, supportPhone: e.target.value })} />
            </div>
            <div style={{ borderTop: '1px solid var(--color-border)', margin: '12px 0 4px', paddingTop: 10, fontWeight: 600, fontSize: 13 }}>Owner login</div>
            <div className="auth-field">
              <label>Owner name</label>
              <input className="input" value={addForm.ownerName} onChange={(e) => setAddForm({ ...addForm, ownerName: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <div className="auth-field" style={{ flex: 1 }}>
                <label>Owner phone</label>
                <input className="input" value={addForm.ownerPhone} onChange={(e) => setAddForm({ ...addForm, ownerPhone: e.target.value })} />
              </div>
              <div className="auth-field" style={{ flex: 1 }}>
                <label>Temp password</label>
                <input className="input" type="text" value={addForm.ownerPassword} onChange={(e) => setAddForm({ ...addForm, ownerPassword: e.target.value })} placeholder="min 6 chars" />
              </div>
            </div>
            <div className="auth-field">
              <label>Owner email (optional)</label>
              <input className="input" type="email" value={addForm.ownerEmail} onChange={(e) => setAddForm({ ...addForm, ownerEmail: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={!addValid || create.isPending} onClick={() => create.mutate()}>Create</button>
            </div>
          </div>
        </div>
      )}

      {editOrg && (
        <div className="modal-overlay" role="presentation" onClick={() => setEditOrg(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit organization</h3>
            <div className="auth-field">
              <label>Name</label>
              <input className="input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Slug</label>
              <input className="input" value={editForm.slug} onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Support phone</label>
              <input className="input" value={editForm.supportPhone} onChange={(e) => setEditForm({ ...editForm, supportPhone: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditOrg(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={update.isPending} onClick={() => update.mutate()}>Save</button>
            </div>
          </div>
        </div>
      )}

      {subOrg && (
        <div className="modal-overlay" role="presentation" onClick={() => setSubOrg(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Subscription — {subOrg.name}</h3>
            <div className="auth-field">
              <label>Plan</label>
              <select className="input" value={subForm.planId} onChange={(e) => setSubForm({ ...subForm, planId: e.target.value })}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (৳{p.priceBdt})</option>
                ))}
              </select>
            </div>
            <div className="auth-field">
              <label>Status</label>
              <select className="input" value={subForm.status} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })}>
                <option value="trialing">trialing — full access</option>
                <option value="active">active — full access (e.g. paid offline)</option>
                <option value="past_due">past_due — access blocked</option>
                <option value="cancelled">cancelled — access blocked</option>
              </select>
              <p style={{ fontSize: 12, color: 'var(--color-muted)', margin: '6px 0 0' }}>
                active / trialing keep the clinic working. past_due / cancelled show its doctors &amp; assistants a paywall (patients are never affected).
              </p>
            </div>
            <div className="auth-field">
              <label>Renews at</label>
              <input type="date" className="input" value={subForm.renewsAt} onChange={(e) => setSubForm({ ...subForm, renewsAt: e.target.value })} />
            </div>
            <div className="auth-field">
              <label>Admin note (offline payment / reason)</label>
              <textarea
                className="input"
                rows={2}
                placeholder="e.g. Paid 5000 BDT cash, receipt #42 — or — suspended for non-payment"
                value={subForm.note}
                onChange={(e) => setSubForm({ ...subForm, note: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setSubOrg(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={updateSub.isPending} onClick={() => updateSub.mutate()}>Save</button>
            </div>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}

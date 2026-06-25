import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type Plan = {
  id: string;
  name: string;
  priceBdt: number;
  active: boolean;
  features: string[];
};

const emptyForm = { name: '', priceBdt: '', features: '', active: true };

export default function SubscriptionsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<Plan | null>(null);
  const [form, setForm] = useState(emptyForm);

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: () => apiFetch<Plan[]>('/platform/plans'),
  });

  const create = useMutation({
    mutationFn: () =>
      apiFetch('/platform/plans', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          priceBdt: Number(form.priceBdt),
          active: form.active,
          features: form.features.split('\n').map((s) => s.trim()).filter(Boolean),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-plans'] });
      setAddOpen(false);
      setForm(emptyForm);
      showToast('Plan created');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const update = useMutation({
    mutationFn: () =>
      apiFetch(`/platform/plans/${editPlan!.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          priceBdt: Number(form.priceBdt),
          active: form.active,
          features: form.features.split('\n').map((s) => s.trim()).filter(Boolean),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-plans'] });
      setEditPlan(null);
      showToast('Plan updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const openEdit = (plan: Plan) => {
    const features = Array.isArray(plan.features) ? plan.features : [];
    setForm({
      name: plan.name,
      priceBdt: String(plan.priceBdt),
      features: features.join('\n'),
      active: plan.active,
    });
    setEditPlan(plan);
  };

  const formFields = (
    <>
      <div className="auth-field">
        <label>Plan name</label>
        <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div className="auth-field">
        <label>Price (BDT / month)</label>
        <input className="input" type="number" value={form.priceBdt} onChange={(e) => setForm({ ...form, priceBdt: e.target.value })} />
      </div>
      <div className="auth-field">
        <label>Features (one per line)</label>
        <textarea className="input" rows={4} value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} />
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
        Active
      </label>
    </>
  );

  return (
    <BackendPortal activePage="subscriptions" title="Subscriptions">
      <PageHeader
        title="Subscription plans"
        subtitle="Doctor and clinic billing tiers (SSL Commerz)"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => { setForm(emptyForm); setAddOpen(true); }}>
            + Add plan
          </button>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div className="grid-3" style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {data.map((plan) => {
            const features = Array.isArray(plan.features) ? plan.features : [];
            return (
              <Card key={plan.id}>
                <div style={{ padding: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <h3 style={{ margin: 0 }}>{plan.name}</h3>
                    <Badge variant={plan.active ? 'success' : 'muted'}>{plan.active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <p style={{ fontSize: 28, fontWeight: 700, margin: '12px 0 4px' }} className="tnum">
                    ৳{plan.priceBdt.toLocaleString()}
                  </p>
                  <p className="muted" style={{ margin: '0 0 12px', fontSize: 13 }}>per month</p>
                  {features.length > 0 && (
                    <ul style={{ margin: '0 0 12px', paddingLeft: 18, fontSize: 13 }}>
                      {features.slice(0, 4).map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(plan)}>Edit</button>
                </div>
              </Card>
            );
          })}
        </div>
      </PageState>

      {addOpen && (
        <div className="modal-overlay" role="presentation" onClick={() => setAddOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>New plan</h3>
            {formFields}
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={!form.name || !form.priceBdt || create.isPending} onClick={() => create.mutate()}>Create</button>
            </div>
          </div>
        </div>
      )}

      {editPlan && (
        <div className="modal-overlay" role="presentation" onClick={() => setEditPlan(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Edit plan</h3>
            {formFields}
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditPlan(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={update.isPending} onClick={() => update.mutate()}>Save</button>
            </div>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}

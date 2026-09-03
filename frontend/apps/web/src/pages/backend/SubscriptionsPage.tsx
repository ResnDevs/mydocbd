import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers, Pencil } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AddActionButton,
  Badge,
  Card,
  Modal,
  ModalField,
  ModalFooter,
  PageHeader,
  useToast,
} from '@connected-care/ui';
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
      <ModalField label="Plan name">
        <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </ModalField>
      <ModalField label="Price (BDT / month)">
        <input className="input" type="number" value={form.priceBdt} onChange={(e) => setForm({ ...form, priceBdt: e.target.value })} />
      </ModalField>
      <ModalField label="Features" hint="One feature per line.">
        <textarea className="input" rows={4} value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} />
      </ModalField>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}>
        <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
        Active plan
      </label>
    </>
  );

  return (
    <BackendPortal activePage="subscriptions" title="Subscriptions">
      <PageHeader
        title="Subscription plans"
        subtitle="Doctor and clinic billing tiers — assign plans from Premium accounts"
        actions={
          <>
            <Link to="/backend/premium" className="btn btn-soft btn-sm">
              Premium accounts
            </Link>
            <AddActionButton
              onClick={() => {
                setForm(emptyForm);
                setAddOpen(true);
              }}
            >
              Add plan
            </AddActionButton>
          </>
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

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="New subscription plan"
        subtitle="Billing tier for doctors and clinics (SSL Commerz)."
        icon={Layers}
        footer={
          <ModalFooter
            onCancel={() => setAddOpen(false)}
            primaryLabel="Create plan"
            onPrimary={() => create.mutate()}
            primaryDisabled={!form.name || !form.priceBdt || create.isPending}
            loading={create.isPending}
          />
        }
      >
        {formFields}
      </Modal>

      <Modal
        open={!!editPlan}
        onClose={() => setEditPlan(null)}
        title="Edit plan"
        subtitle={editPlan?.name}
        icon={Pencil}
        footer={
          <ModalFooter
            onCancel={() => setEditPlan(null)}
            primaryLabel="Save changes"
            onPrimary={() => update.mutate()}
            loading={update.isPending}
          />
        }
      >
        {formFields}
      </Modal>
    </BackendPortal>
  );
}

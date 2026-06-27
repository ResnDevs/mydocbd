import { useState } from 'react';
import { Building2, CreditCard, Pencil } from 'lucide-react';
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
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type OrgRow = {
  id: string;
  name: string;
  slug: string;
  supportPhone?: string | null;
  counts: { users: number; patients: number; chambers: number };
  subscription: { planId: string; status: string; plan: string; renewsAt: string | null } | null;
  createdAt: string;
};

type Plan = { id: string; name: string; priceBdt: number; active: boolean };

export default function PlatformOrganizationsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editOrg, setEditOrg] = useState<OrgRow | null>(null);
  const [subOrg, setSubOrg] = useState<OrgRow | null>(null);
  const [addName, setAddName] = useState('');
  const [editForm, setEditForm] = useState({ name: '', slug: '', supportPhone: '' });
  const [subForm, setSubForm] = useState({ planId: '', status: 'trialing', renewsAt: '' });

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-orgs'],
    queryFn: () => apiFetch<OrgRow[]>('/platform/organizations'),
  });

  const { data: plans = [] } = useQuery({
    queryKey: ['platform-plans'],
    queryFn: () => apiFetch<Plan[]>('/platform/plans'),
  });

  const create = useMutation({
    mutationFn: () => apiFetch('/platform/organizations', { method: 'POST', body: JSON.stringify({ name: addName }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-orgs'] });
      setAddOpen(false);
      setAddName('');
      showToast('Organization created');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const update = useMutation({
    mutationFn: () =>
      apiFetch(`/platform/organizations/${editOrg!.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editForm),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-orgs'] });
      setEditOrg(null);
      showToast('Organization updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const remove = useMutation({
    mutationFn: (org: OrgRow) =>
      apiFetch(`/platform/organizations/${org.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm: org.slug }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-orgs'] });
      showToast('Organization deleted');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Delete failed'),
  });

  const updateSub = useMutation({
    mutationFn: () =>
      apiFetch(`/platform/organizations/${subOrg!.id}/subscription`, {
        method: 'PATCH',
        body: JSON.stringify({
          planId: subForm.planId,
          status: subForm.status,
          renewsAt: subForm.renewsAt || null,
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform-orgs'] });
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
    });
    setSubOrg(o);
  };

  return (
    <AdminPortal activePage="organizations" title="Organizations">
      <PageHeader
        title="Organizations"
        subtitle={`${data.length} clinics on the platform`}
        actions={<AddActionButton onClick={() => setAddOpen(true)}>Add organization</AddActionButton>}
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
                    {o.subscription?.plan && (
                      <span className="muted" style={{ marginLeft: 6, fontSize: 12 }}>{o.subscription.plan}</span>
                    )}
                  </td>
                  <td style={{ padding: '14px 20px', whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(o)}>Edit</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openSub(o)}>Subscription</button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--color-danger)' }}
                      disabled={remove.isPending}
                      onClick={() => {
                        const typed = window.prompt(`Permanently delete "${o.name}" and ALL clinic data?\nType slug to confirm:\n${o.slug}`);
                        if (typed === o.slug) remove.mutate(o);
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

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="New organization"
        subtitle="Add a clinic or diagnostic group to the platform."
        icon={Building2}
        footer={
          <ModalFooter
            onCancel={() => setAddOpen(false)}
            primaryLabel="Create organization"
            onPrimary={() => create.mutate()}
            primaryDisabled={!addName.trim() || create.isPending}
            loading={create.isPending}
          />
        }
      >
        <ModalField label="Clinic / group name">
          <input className="input" value={addName} onChange={(e) => setAddName(e.target.value)} placeholder="Organization name" />
        </ModalField>
      </Modal>

      <Modal
        open={!!editOrg}
        onClose={() => setEditOrg(null)}
        title="Edit organization"
        subtitle={editOrg?.name}
        icon={Pencil}
        footer={
          <ModalFooter
            onCancel={() => setEditOrg(null)}
            primaryLabel="Save changes"
            onPrimary={() => update.mutate()}
            loading={update.isPending}
          />
        }
      >
        <ModalField label="Name">
          <input className="input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
        </ModalField>
        <ModalField label="Slug">
          <input className="input" value={editForm.slug} onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })} />
        </ModalField>
        <ModalField label="Support phone">
          <input className="input" value={editForm.supportPhone} onChange={(e) => setEditForm({ ...editForm, supportPhone: e.target.value })} />
        </ModalField>
      </Modal>

      <Modal
        open={!!subOrg}
        onClose={() => setSubOrg(null)}
        title="Subscription"
        subtitle={subOrg?.name}
        icon={CreditCard}
        footer={
          <ModalFooter
            onCancel={() => setSubOrg(null)}
            primaryLabel="Save subscription"
            onPrimary={() => updateSub.mutate()}
            loading={updateSub.isPending}
          />
        }
      >
        <ModalField label="Plan">
          <select className="input" value={subForm.planId} onChange={(e) => setSubForm({ ...subForm, planId: e.target.value })}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (৳{p.priceBdt})
              </option>
            ))}
          </select>
        </ModalField>
        <ModalField label="Status">
          <select className="input" value={subForm.status} onChange={(e) => setSubForm({ ...subForm, status: e.target.value })}>
            <option value="trialing">trialing</option>
            <option value="active">active</option>
            <option value="past_due">past_due</option>
            <option value="cancelled">cancelled</option>
          </select>
        </ModalField>
        <ModalField label="Renews at">
          <input type="date" className="input" value={subForm.renewsAt} onChange={(e) => setSubForm({ ...subForm, renewsAt: e.target.value })} />
        </ModalField>
      </Modal>
    </AdminPortal>
  );
}

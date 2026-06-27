import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { useAssistants } from './hooks';
import { useChamberId } from '../../hooks/clinical';

export default function BackendAssistantsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { data: links = [], isLoading, error, refetch } = useAssistants();
  const { chambers } = useChamberId();
  const [showInvite, setShowInvite] = useState(false);
  const [form, setForm] = useState({ phone: '', name: '', chamberIds: [] as string[] });

  const invite = useMutation({
    mutationFn: () =>
      apiFetch<{ inviteUrl: string }>('/assistants/invites', {
        method: 'POST',
        body: JSON.stringify({ phone: form.phone, name: form.name, chamberIds: form.chamberIds, perms: ['queue', 'appointments', 'patients'] }),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['backend-assistants'] });
      setShowInvite(false);
      showToast(`Invite created — share link copied`);
      void navigator.clipboard?.writeText(res.inviteUrl);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Invite failed'),
  });

  const revoke = useMutation({
    mutationFn: (assistantId: string) => apiFetch(`/assistants/${assistantId}/revoke`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['backend-assistants'] });
      showToast('Assistant link revoked');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Revoke failed'),
  });

  type LinkRow = { assistantId?: string; name: string; email?: string; status: string; perms: string[]; chamberIds: string[] };

  return (
    <BackendPortal activePage="assistants" title="Assistants">
      <PageHeader
        title="Assistants & RBAC"
        subtitle="Doctor–assistant links, chambers, permissions"
        actions={<AddActionButton onClick={() => setShowInvite(true)}>Invite assistant</AddActionButton>}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h"><h3>Assistant links</h3></div>
          <div style={{ padding: '8px 20px 16px' }}>
            {(links as LinkRow[]).map((l, i) => (
              <div key={l.assistantId ?? i} style={{ padding: '14px 0', borderBottom: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{l.name}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{l.email}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Badge>{l.status}</Badge>
                    {l.assistantId && l.status === 'active' && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={revoke.isPending} onClick={() => revoke.mutate(l.assistantId!)}>
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ marginTop: 8, fontSize: 12 }}>
                  <span className="muted">Permissions: </span>
                  {(l.perms as string[]).join(', ')}
                </div>
              </div>
            ))}
            {links.length === 0 && <p className="muted">No assistant links — invite one to get started</p>}
          </div>
        </Card>
      </PageState>

      <Modal
        open={showInvite}
        onClose={() => setShowInvite(false)}
        title="Invite assistant"
        subtitle="Send an SMS link so they can complete registration at /register."
        icon={UserPlus}
        size="lg"
        footer={
          <ModalFooter
            onCancel={() => setShowInvite(false)}
            primaryLabel="Send invite"
            onPrimary={() => invite.mutate()}
            primaryDisabled={!form.name || !form.phone || form.chamberIds.length === 0 || invite.isPending}
            loading={invite.isPending}
          />
        }
      >
        <ModalField label="Full name">
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Assistant name" />
        </ModalField>
        <ModalField label="Mobile" hint="11-digit Bangladesh number">
          <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" />
        </ModalField>
        <ModalField label="Chambers" hint="Select at least one chamber they can access.">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            {chambers.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`chip${form.chamberIds.includes(c.id) ? ' active' : ''}`}
                onClick={() => {
                  setForm({
                    ...form,
                    chamberIds: form.chamberIds.includes(c.id)
                      ? form.chamberIds.filter((id) => id !== c.id)
                      : [...form.chamberIds, c.id],
                  });
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
        </ModalField>
      </Modal>
    </BackendPortal>
  );
}

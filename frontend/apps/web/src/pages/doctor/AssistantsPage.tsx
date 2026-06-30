import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Badge, Card, useModal, useToast } from '@connected-care/ui';
import type { Chamber, PermissionKey } from '@connected-care/types';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { InviteAssistantModal, type InviteFormData } from '../../components/InviteAssistantModal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { useAssistantInvite, useChamberId, useDoctorAssistants, useDoctorSettings, useRevokeAssistant } from '../../hooks/clinical';

const PERM_DEFS = [
  { key: 'queue.manage', label: 'Manage queue' },
  { key: 'patients.register', label: 'Register patients' },
  { key: 'appointments.manage', label: 'Manage appointments' },
  { key: 'vitals.record', label: 'Record vitals' },
];

export default function AssistantsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const { confirm } = useModal();
  const [chamberFilter, setChamberFilter] = useState('all');
  const [inviteOpen, setInviteOpen] = useState(false);

  const { chambers } = useChamberId();
  const { data: settings } = useDoctorSettings();
  const { data: links = [], isLoading, error, refetch } = useDoctorAssistants();
  const invite = useAssistantInvite();
  const revoke = useRevokeAssistant();

  const filtered =
    chamberFilter === 'all'
      ? links
      : links.filter((l) => (l.chamberIds as string[]).includes(chamberFilter));

  const handleInvite = async (data: InviteFormData) => {
    const isEmailContact = data.contact.includes('@');
    try {
      const res = await invite.mutateAsync(
        isEmailContact
          ? {
              email: data.contact.trim().toLowerCase(),
              name: data.name,
              chamberIds: data.chamberIds,
              perms: data.perms,
            }
          : {
              phone: data.contact.replace(/\s/g, ''),
              name: data.name,
              chamberIds: data.chamberIds,
              perms: data.perms,
            },
      );
      setInviteOpen(false);
      const { delivery, inviteUrl } = res;
      if (delivery?.channel === 'email' && delivery.sent) {
        showToast(`Invitation email sent to ${data.contact}`);
      } else if (delivery?.channel === 'email') {
        if (inviteUrl) void navigator.clipboard?.writeText(inviteUrl);
        showToast(
          delivery.error
            ? `Email failed — link copied for ${data.name}`
            : `Invitation email sent to ${data.contact}`,
        );
      } else if (delivery?.channel === 'sms' && delivery.sent) {
        showToast(`Invitation SMS sent to ${data.contact}`);
      } else if (inviteUrl) {
        void navigator.clipboard?.writeText(inviteUrl);
        showToast(
          delivery?.demo
            ? `SMS gateway not connected — invite link copied for ${data.name}`
            : delivery?.error
              ? `${delivery.error} — link copied`
              : `Invite link copied for ${data.name}`,
        );
      } else {
        showToast(`Invite sent to ${data.name}`);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Invite failed');
    }
  };

  const handleRevoke = async (id: string, name: string) => {
    const ok = await confirm({
      title: `Revoke access for ${name}?`,
      body: 'They will be signed out and removed from your chambers. You can re-invite later.',
      confirmLabel: 'Revoke access',
    });
    if (!ok) return;
    await revoke.mutateAsync(id);
    showToast(`${name} access revoked`);
  };

  return (
    <DoctorPortal activePage="assistants" title="My Assistants">
      <div className="page-h">
        <div>
          <h1>{t('assistants.title', 'My Assistants')}</h1>
          <p>{t('assistants.subtitle', 'Assign assistants to your chambers and control what each can do.')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setInviteOpen(true)}>
          <UserPlus size={16} /> {t('common.inviteAssistant', 'Invite assistant')}
        </button>
      </div>

      {settings?.worksWithoutAssistant && (
        <div className="banner banner-warn" style={{ marginBottom: 16 }}>
          {t('assistants.soloBanner', 'Solo practice enabled — you manage queue and appointments yourself. Assistants are optional; invite one only if you need front-desk help.')}
        </div>
      )}

      <div className="ch-pills">
        <button type="button" className={`chip${chamberFilter === 'all' ? ' active' : ''}`} onClick={() => setChamberFilter('all')}>
          {t('common.allChambers', 'All chambers')} <span className="cnt">{links.length}</span>
        </button>
        {chambers.map((c) => (
          <button key={c.id} type="button" className={`chip${chamberFilter === c.id ? ' active' : ''}`} onClick={() => setChamberFilter(c.id)}>
            {c.name}{' '}
            <span className="cnt">{links.filter((l) => l.chamberIds.includes(c.id)).length}</span>
          </button>
        ))}
      </div>

      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {!filtered.length ? (
          <Card>
            <div style={{ padding: '48px 24px', textAlign: 'center' }}>
              <h3 style={{ marginBottom: 8 }}>{t('assistants.noAssistants', 'No assistants here yet')}</h3>
              <p className="muted" style={{ marginBottom: 16 }}>
                {settings?.worksWithoutAssistant
                  ? 'You marked this practice as solo — use Queue and Appointments in the doctor portal. Invite an assistant anytime if you need help.'
                  : 'Invite an assistant and assign them to a chamber to get started. Or enable solo practice in Settings.'}
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setInviteOpen(true)}>
                {t('common.inviteAssistant', 'Invite assistant')}
              </button>
            </div>
          </Card>
        ) : (
          <div className="as-grid">
            {filtered.map((row) => {
              const chs = chambers.filter((c) => row.chamberIds.includes(c.id));
              return (
                <Card key={row.assistantId} className="ascard">
                  <div className="as-top">
                    <div className="av avatar-init" style={{ background: 'linear-gradient(135deg,#A6CCC1,#3F7A68)' }}>
                      {row.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="nm">{row.name}</div>
                      <div className="em">{row.email ?? 'Phone login'}</div>
                    </div>
                    {row.status === 'pending' ? <Badge variant="yellow">{t('common.invitePending', 'Invite pending')}</Badge> : <Badge variant="success">{t('common.active', 'Active')}</Badge>}
                  </div>
                  <div className="as-sec">
                    <h4>{t('common.chambers', 'Chambers')} ({chs.length})</h4>
                    <div className="chip-row">
                      {chs.map((c) => (
                        <span key={c.id} className="miniptag">
                          {c.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="as-sec">
                    <h4>{t('common.permissions', 'Permissions')} ({row.perms.length})</h4>
                    <div className="chip-row">
                      {row.perms.slice(0, 5).map((p) => (
                        <span key={p} className="miniptag">
                          {PERM_DEFS.find((d) => d.key === p)?.label ?? p}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="as-foot">
                    <button type="button" className="btn btn-cta btn-sm" onClick={() => void handleRevoke(row.assistantId, row.name)}>
                      {t('common.revoke', 'Revoke')}
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </PageState>

      <InviteAssistantModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onSubmit={handleInvite}
        chambers={chambers as Chamber[]}
        permissionDefs={PERM_DEFS.map((p) => ({ key: p.key as PermissionKey, label: p.label, desc: '' }))}
        title="Invite an assistant"
        loading={invite.isPending}
      />
    </DoctorPortal>
  );
}

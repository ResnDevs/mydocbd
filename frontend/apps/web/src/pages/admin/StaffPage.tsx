import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { InviteStaffModal, type InviteStaffFormData } from '../../components/InviteStaffModal';
import { useAdminChambers, useAdminDoctors, useInviteStaff, usePatchStaffUser, useStaff } from '../../hooks/clinical';

export default function StaffPage({ portal = 'admin' }: { portal?: 'admin' | 'org' }) {
  const t = usePortalT();
  const [modalOpen, setModalOpen] = useState(false);
  const { data: staff = [], isLoading, error, refetch } = useStaff();
  const { data: doctors = [] } = useAdminDoctors();
  const { data: chambers = [] } = useAdminChambers();
  const inviteStaff = useInviteStaff();
  const patchStaff = usePatchStaffUser();
  const { showToast } = useToast();

  const handleInvite = async (data: InviteStaffFormData) => {
    try {
      const res = (await inviteStaff.mutateAsync(data as unknown as Record<string, unknown>)) as {
        inviteUrl?: string;
        presetName?: string | null;
      };
      setModalOpen(false);
      if (res.inviteUrl) {
        void navigator.clipboard?.writeText(res.inviteUrl);
        showToast(`Invite link copied for ${data.name}`);
      } else if (res.presetName) {
        showToast(`${data.name} added as ${res.presetName}`);
      } else {
        showToast(`${data.name} added as clinic admin`);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not invite staff');
    }
  };

  const Shell = portal === 'org' ? OrgPortal : AdminPortal;
  const rolesPath = portal === 'org' ? '/org/roles' : '/admin/roles';

  return (
    <Shell activePage="staff" title="Staff & Roles">
      <PageHeader
        title={t('staff.title', 'Staff & roles')}
        subtitle={
          portal === 'org'
            ? 'Manage all individual hospital department staff, logins, and role assignments'
            : t('staff.subtitle', 'Doctors, assistants, and clinic admins')
        }
        actions={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to={rolesPath} className="btn btn-soft">
              Roles &amp; permissions
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
              + {t('common.inviteStaff', 'Add / invite staff')}
            </button>
          </div>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          {staff.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>
              {t('staff.noStaff', 'No staff yet — add a hospital department role or invite an assistant.')}
            </p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '14px 20px', textAlign: 'left' }}>{t('common.colName', 'Name')}</th>
                  <th>{t('common.colRole', 'Role')}</th>
                  <th>{t('common.colBranch', 'Branch')}</th>
                  <th>{t('common.colLastActive', 'Last active')}</th>
                  <th>{t('common.colStatus', 'Status')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '14px 20px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="avatar-init" style={{ width: 32, height: 32, fontSize: 11, background: s.avatarColors[0] }}>
                          {s.name[0]}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600 }}>{s.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                            {[s.phone, s.email].filter(Boolean).join(' · ') || '—'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {s.grantedRoles && s.grantedRoles.length > 0 ? (
                          s.grantedRoles.map((r) => (
                            <Badge key={r} variant="blue">
                              {r}
                            </Badge>
                          ))
                        ) : (
                          <Badge variant="blue">{s.role}</Badge>
                        )}
                        {s.grantedRoles && s.grantedRoles.length > 0 && (
                          <span className="muted" style={{ fontSize: 11.5 }}>
                            ({s.role})
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{s.branch}</td>
                    <td className="muted">{s.lastActive}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={patchStaff.isPending}
                        onClick={() =>
                          patchStaff.mutate(
                            { id: s.id, active: !s.active },
                            {
                              onSuccess: () => showToast(s.active ? `${s.name} deactivated` : `${s.name} activated`),
                              onError: (e) => showToast(e instanceof Error ? e.message : 'Update failed'),
                            },
                          )
                        }
                      >
                        <Badge variant={s.active ? 'success' : 'orange'}>{s.active ? t('common.active', 'Active') : t('common.inactive', 'Inactive')}</Badge>
                      </button>
                    </td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </PageState>

      <InviteStaffModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={(data) => void handleInvite(data)}
        doctors={doctors.map((d) => ({ id: d.id, name: d.name }))}
        chambers={chambers.map((c) => ({ id: c.id, name: c.name, city: c.city }))}
        loading={inviteStaff.isPending}
        defaultMode={portal === 'org' ? 'hospital_role' : 'assistant'}
      />
    </Shell>
  );
}

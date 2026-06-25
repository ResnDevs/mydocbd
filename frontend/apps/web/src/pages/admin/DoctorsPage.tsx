import { useState } from 'react';
import { Badge, Card, PageHeader, useModal, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { AddDoctorModal, type AddDoctorFormData } from '../../components/AddDoctorModal';
import { usePortalT } from '../../context/PortalI18nContext';
import { useAdminDashboard, useAdminDoctors, useCreateDoctor, useDeactivateDoctor, useUpdateDoctor } from '../../hooks/clinical';

export default function DoctorsPage() {
  const t = usePortalT();
  const [modalOpen, setModalOpen] = useState(false);
  const [editDoctor, setEditDoctor] = useState<{
    id: string;
    name: string;
    spec: string;
    bmdc: string;
    active: boolean;
  } | null>(null);
  const [editForm, setEditForm] = useState({ name: '', spec: '', bmdc: '' });
  const { data: doctors = [], isLoading, error, refetch } = useAdminDoctors();
  const { data: dash } = useAdminDashboard();
  const createDoctor = useCreateDoctor();
  const updateDoctor = useUpdateDoctor();
  const deactivateDoctor = useDeactivateDoctor();
  const { showToast } = useToast();
  const { confirm } = useModal();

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
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not add doctor');
    }
  };

  const openEdit = (d: { id: string; name: string; spec: string; bmdc?: string | null; active: boolean }) => {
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
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const handleDeactivate = async (d: { id: string; name: string; active: boolean }) => {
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
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not deactivate');
    }
  };

  return (
    <AdminPortal activePage="doctors" title="Doctors">
      <PageHeader
        title={t('doctors.title', 'Doctors')}
        subtitle={`${doctors.length} ${t('doctors.subtitle', 'registered · BMDC verified')}`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
            + {t('common.addDoctor', 'Add doctor')}
          </button>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          {doctors.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>
              {t('doctors.noDoctors', 'No doctors registered — click Add doctor to onboard one.')}
            </p>
          ) : (
            doctors.map((d) => {
              const perf = dash?.topDoctors.find((t) => t.name === d.name);
              return (
                <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: '1px solid var(--color-border)' }}>
                  <div className="avatar-init" style={{ background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                    {d.name
                      .split(' ')
                      .slice(1)
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2) || d.name.slice(0, 2)}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{d.name}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                      {d.email ?? d.phone} · {d.spec} · {d.chambers.map((c) => c.name).join(', ') || 'No chamber assigned'}
                    </div>
                  </div>
                  {perf && <span className="muted">{perf.patientCount} {t('common.prescriptions', 'prescriptions')}</span>}
                  <Badge variant={d.active ? 'success' : 'orange'}>{d.active ? t('common.active', 'Active') : t('common.inactive', 'Inactive')}</Badge>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(d)}>{t('common.edit', 'Edit')}</button>
                  {d.active && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={deactivateDoctor.isPending}
                      onClick={() => void handleDeactivate(d)}
                    >
                      {t('common.deactivate', 'Deactivate')}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </Card>
      </PageState>

      <AddDoctorModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={(data) => void handleAdd(data)}
        loading={createDoctor.isPending}
      />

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
              <label>BMDC number</label>
              <input className="input" value={editForm.bmdc} onChange={(e) => setEditForm({ ...editForm, bmdc: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditDoctor(null)}>{t('common.cancel', 'Cancel')}</button>
              <button type="button" className="btn btn-primary" disabled={updateDoctor.isPending} onClick={() => void handleSaveEdit()}>{t('common.save', 'Save')}</button>
            </div>
          </div>
        </div>
      )}
    </AdminPortal>
  );
}

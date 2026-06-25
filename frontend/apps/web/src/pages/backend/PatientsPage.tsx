import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { TablePagination } from '../../components/TablePagination';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch, getApiToken } from '../../lib/api';
import { usePatients } from './hooks';
import type { Patient } from '@connected-care/types';

type BackendPatient = Patient & { organizationName?: string; createdAt?: string };

export default function BackendPatientsPage() {
  const t = usePortalT();
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = usePatients(page);
  const patients = data?.items ?? [];
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', age: 30, sex: 'M', blood: 'O+', phone: '' });

  const remove = async (id: string, name: string) => {
    if (!confirm(`Delete patient ${name}? This cannot be undone.`)) return;
    try {
      await apiFetch(`/patients/${id}`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: ['backend-patients'] });
      showToast('Patient deleted');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const purge = async (id: string, name: string) => {
    const typed = prompt(`GDPR purge removes portal login and all records for ${name}.\nType patient ID to confirm:\n${id}`);
    if (typed !== id) return;
    try {
      await apiFetch(`/patients/${id}/purge`, { method: 'POST', body: JSON.stringify({ confirm: id }) });
      qc.invalidateQueries({ queryKey: ['backend-patients'] });
      showToast('Patient data purged');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Purge failed');
    }
  };

  const create = async () => {
    try {
      await apiFetch('/patients', { method: 'POST', body: JSON.stringify(form) });
      qc.invalidateQueries({ queryKey: ['backend-patients'] });
      setShowForm(false);
      showToast('Patient created');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  const exportCsv = async () => {
    const token = getApiToken();
    try {
      const res = await fetch('/api/v1/platform/export/patients.csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `platform-patients-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Patients exported');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Export failed');
    }
  };

  return (
    <BackendPortal activePage="patients" title="Patients">
      <PageHeader
        title={t('patients.title', 'Patients')}
        subtitle={t('patients.subtitle', 'All patient records across organizations')}
        actions={
          <>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginRight: 8 }} onClick={() => void exportCsv()}>
              {t('common.exportCsv', 'Export CSV')}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowForm((v) => !v)}>
              {showForm ? t('common.cancel', 'Cancel') : t('common.newPatient', 'New patient')}
            </button>
          </>
        }
      />
      {error && <div className="banner banner-warn">{String(error)}</div>}
      {showForm && (
        <div style={{ marginBottom: 16 }}>
          <Card>
            <div className="card-h"><h3>{t('patients.registerPatient', 'Register patient')}</h3></div>
            <div style={{ padding: 20, display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr' }}>
              <input className="input" placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <input className="input" type="number" placeholder="Age" value={form.age} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} />
              <input className="input" placeholder="Sex (M/F)" value={form.sex} onChange={(e) => setForm({ ...form, sex: e.target.value })} />
              <input className="input" placeholder="Blood group" value={form.blood} onChange={(e) => setForm({ ...form, blood: e.target.value })} />
              <button type="button" className="btn btn-primary" onClick={create}>{t('common.createPatient', 'Create patient')}</button>
            </div>
          </Card>
        </div>
      )}
      <Card>
        <div className="card-h">
          <h3>{t('common.patientDirectory', 'Patient directory')}</h3>
          <Badge>{data?.total ?? patients.length} {t('patients.records', 'records')}</Badge>
        </div>
        {isLoading ? (
          <p style={{ padding: 20 }}>{t('common.loading', 'Loading…')}</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('common.colId', 'ID')}</th>
                  <th>{t('common.colName', 'Name')}</th>
                  <th>Organization</th>
                  <th>{t('common.colAgeSex', 'Age/Sex')}</th>
                  <th>{t('common.colBlood', 'Blood')}</th>
                  <th>{t('common.colPhone', 'Phone')}</th>
                  <th>Registered</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => {
                  const row = p as BackendPatient;
                  return (
                  <tr key={p.id}>
                    <td><code>{p.id}</code></td>
                    <td>{p.name}</td>
                    <td>{row.organizationName ?? '—'}</td>
                    <td>{p.age}{p.sex}</td>
                    <td>{p.blood}</td>
                    <td>{p.phone}</td>
                    <td>{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Link to={`/backend/patients/${p.id}`} className="btn btn-soft btn-sm">{t('common.edit', 'Edit')}</Link>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void remove(p.id, p.name)}>{t('common.delete', 'Delete')}</button>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--color-danger)' }} onClick={() => void purge(p.id, p.name)}>{t('common.gdprPurge', 'GDPR purge')}</button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && (
          <TablePagination
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            onPage={setPage}
          />
        )}
      </Card>
    </BackendPortal>
  );
}

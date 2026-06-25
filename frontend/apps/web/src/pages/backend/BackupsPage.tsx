import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { apiFetch, getApiToken } from '../../lib/api';

type BackupRun = {
  id: string;
  status: string;
  source: string;
  patientCount: number;
  prescriptionCount: number;
  userCount: number;
  auditCount: number;
  exportPath?: string | null;
  triggeredByName?: string;
  createdAt: string;
};

type RunResult = BackupRun & {
  exports: Record<string, string>;
};

export default function BackupsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const qc = useQueryClient();

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-backups'],
    queryFn: () => apiFetch<BackupRun[]>('/platform/backups'),
  });

  const runBackup = useMutation({
    mutationFn: () => apiFetch<RunResult>('/platform/backups/run', { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['platform-backups'] });
      showToast('Backup completed — JSON snapshot + report file index saved on server');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Backup failed'),
  });

  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState('');
  const [restoreFile, setRestoreFile] = useState<File | null>(null);

  const restore = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/v1/platform/import/database', {
        method: 'POST',
        headers: { Authorization: `Bearer ${getApiToken() ?? ''}`, 'x-confirm-restore': 'RESTORE' },
        body: form,
      });
      if (!res.ok) {
        const msg = await res.json().then((d) => d?.error?.message).catch(() => null);
        throw new Error(msg || `Restore failed (${res.status})`);
      }
      return res.json() as Promise<{ ok: boolean; restoredBytes: number }>;
    },
    onSuccess: () => {
      setRestoreFile(null);
      void qc.invalidateQueries();
      showToast('Database restored from SQL dump');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Restore failed'),
  });

  const resetAll = useMutation({
    mutationFn: () => apiFetch<{ organizationsRemoved: number }>('/platform/reset', { method: 'POST', body: JSON.stringify({ confirm: 'RESET' }) }),
    onSuccess: (r) => {
      setResetOpen(false);
      setResetText('');
      void qc.invalidateQueries();
      showToast(`All data wiped — ${r.organizationsRemoved} organization(s) removed`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Reset failed'),
  });

  // Downloads carry the bearer token (a plain <a href> would 401), then save the
  // response as a file via a blob URL.
  const downloadFile = async (href: string, fallbackName: string) => {
    try {
      const res = await fetch(href, { headers: { Authorization: `Bearer ${getApiToken() ?? ''}` } });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const disposition = res.headers.get('content-disposition') ?? '';
      const match = disposition.match(/filename=([^;]+)/);
      const name = match ? match[1].trim().replace(/"/g, '') : fallbackName;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Download failed');
    }
  };

  const exports = [
    { label: t('backups.exportAll', 'Everything (JSON)'), href: '/api/v1/platform/export/all.json' },
    { label: t('backups.exportSql', 'Whole database (SQL dump)'), href: '/api/v1/platform/export/database.sql' },
    { label: t('backups.exportFiles', 'Medical files (ZIP)'), href: '/api/v1/platform/export/files.zip' },
    { label: t('backups.exportPatients', 'Patients CSV'), href: '/api/v1/admin/export/patients.csv' },
    { label: t('backups.exportPrescriptions', 'Prescriptions CSV'), href: '/api/v1/admin/export/prescriptions.csv' },
    { label: t('backups.exportAudit', 'Audit log CSV'), href: '/api/v1/audit/export.csv' },
    { label: t('backups.exportLoginLogs', 'Login logs CSV'), href: '/api/v1/platform/login-logs/export.csv' },
  ];

  return (
    <BackendPortal activePage="backups" title="Backups">
      <PageHeader
        title={t('backups.title', 'Database backups')}
        subtitle={t('backups.subtitle', 'JSON data snapshots on server + CSV export bundle')}
        actions={
          <button type="button" className="btn btn-primary" disabled={runBackup.isPending} onClick={() => runBackup.mutate()}>
            {runBackup.isPending ? t('backups.running', 'Running…') : t('backups.runNow', 'Run backup now')}
          </button>
        }
      />
      <div style={{ marginBottom: 18 }}>
        <Card>
          <div className="card-h"><h3>{t('backups.exportBundle', 'Export bundle')}</h3></div>
          <div style={{ padding: '12px 20px 20px', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {exports.map((e) => (
              <button key={e.href} type="button" className="btn btn-ghost btn-sm" onClick={() => void downloadFile(e.href, 'export')}>{e.label}</button>
            ))}
          </div>
        </Card>
      </div>
      <div style={{ marginBottom: 18 }}>
        <Card>
          <div className="card-h"><h3>{t('backups.restore', 'Restore database')}</h3></div>
          <div style={{ padding: '12px 20px 20px', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <p className="muted" style={{ width: '100%', margin: '0 0 4px', fontSize: 13 }}>
              {t('backups.restoreHint', 'Upload a previously downloaded SQL dump. This OVERWRITES the entire database — download a fresh export first.')}
            </p>
            <input
              type="file"
              accept=".sql"
              onChange={(e) => setRestoreFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={!restoreFile || restore.isPending}
              onClick={() => {
                if (restoreFile && window.confirm('Overwrite the ENTIRE database with this SQL dump? This cannot be undone.')) {
                  restore.mutate(restoreFile);
                }
              }}
            >
              {restore.isPending ? t('common.restoring', 'Restoring…') : t('backups.restoreBtn', 'Restore from SQL dump')}
            </button>
          </div>
        </Card>
      </div>
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h">
            <h3>{t('backups.history', 'Backup history')}</h3>
            <Badge>{data.length}</Badge>
          </div>
          {data.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>{t('backups.noRuns', 'No backup runs yet — click Run backup now')}</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('common.colDate', 'Date')}</th>
                    <th>{t('backups.source', 'Source')}</th>
                    <th>{t('common.colPatient', 'Patients')}</th>
                    <th>{t('backups.prescriptions', 'Rx')}</th>
                    <th>{t('common.users', 'Users')}</th>
                    <th>{t('backups.audit', 'Audit')}</th>
                    <th>{t('backups.triggeredBy', 'By')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((r) => (
                    <tr key={r.id}>
                      <td>{new Date(r.createdAt).toLocaleString()}</td>
                      <td><Badge variant={r.source === 'scheduled' ? 'blue' : 'success'}>{r.source}</Badge></td>
                      <td>{r.patientCount}</td>
                      <td>{r.prescriptionCount}</td>
                      <td>{r.userCount}</td>
                      <td>{r.auditCount}</td>
                      <td className="muted">{r.triggeredByName ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </PageState>

      <div style={{ marginTop: 18 }}>
        <Card>
          <div className="card-h"><h3 style={{ color: '#C2410C' }}>{t('backups.dangerZone', 'Danger zone')}</h3></div>
          <div style={{ padding: '12px 20px 20px' }}>
            <p className="muted" style={{ marginTop: 0, marginBottom: 14, fontSize: 13.5, lineHeight: 1.5 }}>
              {t('backups.resetDesc', 'Permanently delete ALL clinics, doctors, patients, appointments and prescriptions. Your platform admin account and subscription plans are kept. Download an export first — this cannot be undone.')}
            </p>
            <button type="button" className="btn btn-sm" style={{ background: '#FEE2E2', color: '#B91C1C' }} onClick={() => setResetOpen(true)}>
              {t('backups.resetAll', 'Reset — delete all data')}
            </button>
          </div>
        </Card>
      </div>

      {resetOpen && (
        <div className="modal-overlay" role="presentation" onClick={() => setResetOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ color: '#B91C1C' }}>{t('backups.resetConfirmTitle', 'Delete all data?')}</h3>
            <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
              {t('backups.resetConfirmBody', 'This wipes every clinic, doctor, patient and prescription. Type RESET to confirm.')}
            </p>
            <div className="auth-field">
              <label>{t('backups.resetType', 'Type RESET')}</label>
              <input className="input" value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="RESET" />
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setResetOpen(false)}>{t('common.cancel', 'Cancel')}</button>
              <button
                type="button"
                className="btn"
                style={{ background: '#DC2626', color: '#fff' }}
                disabled={resetText !== 'RESET' || resetAll.isPending}
                onClick={() => resetAll.mutate()}
              >
                {resetAll.isPending ? t('backups.resetting', 'Wiping…') : t('backups.resetConfirmBtn', 'Delete everything')}
              </button>
            </div>
          </div>
        </div>
      )}
    </BackendPortal>
  );
}

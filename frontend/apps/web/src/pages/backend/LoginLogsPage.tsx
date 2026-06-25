import { useState } from 'react';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { useQuery } from '@tanstack/react-query';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

export default function LoginLogsPage() {
  const [phone, setPhone] = useState('');

  const qs = new URLSearchParams({ limit: '200' });
  if (phone.trim()) qs.set('phone', phone.trim());

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['platform-login-logs', phone],
    queryFn: () =>
      apiFetch<
        Array<{
          id: string;
          phone: string;
          success: boolean;
          role?: string;
          ip?: string;
          userAgent?: string;
          createdAt: string;
        }>
      >(`/platform/login-logs?${qs}`),
  });

  return (
    <BackendPortal activePage="login-logs" title="Login Logs">
      <PageHeader title="Login logs" subtitle="Sign-in attempts by mobile or email" />
      <div style={{ marginBottom: 16 }}>
        <Card>
          <div style={{ padding: 20, display: 'flex', gap: 12, maxWidth: 480 }}>
            <input
              className="input"
              placeholder="Filter by phone or email…"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => refetch()}>
              Refresh
            </button>
            <a href={`/api/v1/platform/login-logs/export.csv?${qs}`} className="btn btn-soft btn-sm">
              Export CSV
            </a>
          </div>
        </Card>
      </div>
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left' }}>Contact</th>
                <th>Role</th>
                <th>Result</th>
                <th>IP</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {data.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ padding: '14px 20px' }} className="tnum">
                    {log.phone}
                  </td>
                  <td>{log.role ?? '—'}</td>
                  <td>
                    <Badge variant={log.success ? 'success' : 'danger'}>
                      {log.success ? 'Success' : 'Failed'}
                    </Badge>
                  </td>
                  <td className="muted" style={{ fontSize: 12 }}>
                    {log.ip ?? '—'}
                  </td>
                  <td className="muted" style={{ fontSize: 12 }}>
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </PageState>
    </BackendPortal>
  );
}

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, PageHeader } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { apiFetch } from '../../lib/api';

export default function BackendAuditPage() {
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const qs = new URLSearchParams({ limit: '200' });
  if (action) qs.set('action', action);
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);

  const { data: logs = [], isLoading, refetch } = useQuery({
    queryKey: ['backend-audit', action, from, to],
    queryFn: () => apiFetch<Array<{ at: string; actorName: string; actorRole: string; action: string; detail?: string }>>(`/audit?${qs}`),
  });

  return (
    <BackendPortal activePage="audit" title="Audit log">
      <PageHeader
        title="Audit log"
        subtitle="Filter by action type or date range · export from browser"
        actions={<button type="button" className="btn btn-ghost btn-sm" onClick={() => refetch()}>Refresh</button>}
      />
      <div style={{ marginBottom: 16 }}>
      <Card>
        <div style={{ padding: 20, display: 'grid', gap: 12, gridTemplateColumns: '1fr 1fr 1fr auto' }}>
          <input className="input" placeholder="Action contains…" value={action} onChange={(e) => setAction(e.target.value)} />
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <a href={`/api/v1/audit/export.csv?${qs}`} className="btn btn-soft btn-sm">Export audit CSV</a>
          <a href={`/api/v1/admin/export/prescriptions.csv`} className="btn btn-ghost btn-sm">Export Rx CSV</a>
        </div>
      </Card>
      </div>
      <Card>
        <div className="card-h"><h3>Platform activity</h3></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>When</th><th>Actor</th><th>Role</th><th>Action</th><th>Detail</th></tr>
              </thead>
              <tbody>
                {logs.map((l, i) => (
                  <tr key={i}>
                    <td style={{ fontSize: 12 }}>{new Date(l.at).toLocaleString()}</td>
                    <td>{l.actorName}</td>
                    <td>{l.actorRole}</td>
                    <td><code>{l.action}</code></td>
                    <td className="muted">{l.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </BackendPortal>
  );
}

import { useEffect, useState } from 'react';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { BloodPortalShell } from '../../../layouts/BloodPortalShell';
import { PageState } from '../../../components/PageState';
import { TablePagination } from '../../../components/TablePagination';
import { adminListEmailLogs } from '../../../lib/blood';

type Log = { id: string; kind: string; toAddress: string; subject: string; status: string; createdAt: string };

const KIND_LABELS: Record<string, string> = {
  blood_request: 'Emergency request',
  contact: 'Contact form',
  requester_confirm: 'Confirmation',
};

const STATUS_VARIANT: Record<string, 'success' | 'yellow' | 'danger' | 'muted'> = {
  sent: 'success',
  demo: 'yellow',
  failed: 'danger',
};

export default function BloodEmailLogsPage() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Log[]; total: number; totalPages: number; page: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const load = () => {
    setLoading(true);
    adminListEmailLogs({ page })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e : new Error('Load failed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page]);

  return (
    <BloodPortalShell activePage="blood-emails" title="Email logs">
      <PageHeader title="Blood email logs" subtitle="Notifications sent for Knock Us requests, contacts, and confirmations" />
      <PageState loading={loading} error={error} onRetry={load} empty={!data?.items.length} emptyTitle="No email logs">
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>To</th>
                  <th>Subject</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((l) => (
                  <tr key={l.id}>
                    <td>{l.createdAt.replace('T', ' ').slice(0, 19)}</td>
                    <td>{KIND_LABELS[l.kind] ?? l.kind}</td>
                    <td>{l.toAddress}</td>
                    <td style={{ maxWidth: 280 }}>{l.subject}</td>
                    <td>
                      <Badge variant={STATUS_VARIANT[l.status] ?? 'muted'} dot={false}>
                        {l.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data && <TablePagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />}
        </Card>
      </PageState>
    </BloodPortalShell>
  );
}

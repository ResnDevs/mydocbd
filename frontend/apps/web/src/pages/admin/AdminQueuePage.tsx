import { Badge, Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { useChamberId, useQueueState } from '../../hooks/clinical';

export default function AdminQueuePage() {
  const { chamberId, chambers } = useChamberId();
  const { data, isLoading, error, refetch } = useQueueState(chamberId);
  const queue = data?.waiting ?? [];

  return (
    <AdminPortal activePage="queue" title="Queue">
      <PageHeader title="Live queue" subtitle="Read-only view — manage queue from doctor or assistant portal" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h">
            <h3>{chambers.find((c) => c.id === chamberId)?.name ?? 'Chamber queue'}</h3>
            <Badge>{queue.length} waiting</Badge>
          </div>
          {queue.length === 0 ? (
            <p style={{ padding: 20, color: 'var(--color-muted)' }}>No patients in queue.</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: '0 20px 20px' }}>
              {queue.map((e, i) => (
                <li key={e.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--color-border)' }}>
                  <strong>{i + 1}. {e.name}</strong>
                  <span className="muted" style={{ marginLeft: 8, fontSize: 13 }}>{e.status}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </PageState>
    </AdminPortal>
  );
}

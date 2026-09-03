import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { useChamberId, useQueueActions, useQueueState } from '../../hooks/clinical';

export default function AdminQueuePage() {
  const { showToast } = useToast();
  const { chamberId, chambers, setChamberId } = useChamberId();
  const { data, isLoading, error, refetch } = useQueueState(chamberId);
  const { callNext, complete, skip } = useQueueActions(chamberId);
  const queue = data?.waiting ?? [];
  const current = data?.current;

  const run = async (action: 'next' | 'complete' | 'skip') => {
    try {
      if (action === 'next') await callNext.mutateAsync();
      else if (action === 'complete') await complete.mutateAsync();
      else await skip.mutateAsync();
      showToast(action === 'next' ? 'Called next patient' : action === 'complete' ? 'Visit completed' : 'Patient skipped');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Queue action failed');
    }
  };

  return (
    <AdminPortal activePage="queue" title="Queue">
      <PageHeader
        title="Live queue"
        subtitle="Monitor and intervene — call next, complete, or skip"
        actions={
          <select
            className="input"
            style={{ minWidth: 180 }}
            value={chamberId}
            onChange={(e) => setChamberId(e.target.value)}
            aria-label="Chamber"
          >
            {chambers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div style={{ display: 'grid', gap: 16 }}>
          <Card>
            <div className="card-h">
              <h3>Now serving</h3>
              <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                <button type="button" className="btn btn-primary btn-sm" disabled={callNext.isPending} onClick={() => void run('next')}>
                  Call next
                </button>
                <button type="button" className="btn btn-soft btn-sm" disabled={complete.isPending || !current} onClick={() => void run('complete')}>
                  Complete
                </button>
                <button type="button" className="btn btn-ghost btn-sm" disabled={skip.isPending || !current} onClick={() => void run('skip')}>
                  Skip
                </button>
              </div>
            </div>
            {current ? (
              <p style={{ padding: '0 20px 20px', margin: 0 }}>
                <strong>{(current as { name?: string }).name ?? 'Patient'}</strong>
                <span className="muted" style={{ marginLeft: 8 }}>
                  {(current as { status?: string }).status}
                </span>
              </p>
            ) : (
              <p className="muted" style={{ padding: '0 20px 20px' }}>
                No patient being seen — tap Call next.
              </p>
            )}
          </Card>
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
                    <strong>
                      {i + 1}. {e.name}
                    </strong>
                    <span className="muted" style={{ marginLeft: 8, fontSize: 13 }}>
                      {e.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </PageState>
    </AdminPortal>
  );
}

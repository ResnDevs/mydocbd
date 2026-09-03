import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { apiFetch } from '../../lib/api';

type PharmacyOrder = {
  id: string;
  patientName: string;
  patientPhone: string;
  status: string;
  dx: string | null;
  lines: Array<{ name: string; dose: string; duration: string; generic: string | null }>;
  createdAt: string;
};

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  ready: 'Ready',
  dispensed: 'Dispensed',
  cancelled: 'Cancelled',
};

export default function PharmacyOrdersPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['pharmacy-orders'],
    queryFn: async () => {
      const res = await apiFetch<{ items: PharmacyOrder[] }>('/pharmacy/orders');
      return res.items;
    },
    refetchInterval: 20_000,
  });

  const update = useMutation({
    mutationFn: ({ id, status, deductInventory }: { id: string; status: string; deductInventory?: boolean }) =>
      apiFetch(`/pharmacy/orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, deductInventory }),
      }),
    onSuccess: () => {
      showToast('Updated');
      void qc.invalidateQueries({ queryKey: ['pharmacy-orders'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Update failed'),
  });

  const open = orders.filter((o) => o.status !== 'dispensed' && o.status !== 'cancelled');
  const done = orders.filter((o) => o.status === 'dispensed' || o.status === 'cancelled');

  return (
    <AssistantPortal activePage="pharmacy" title="Pharmacy">
      <PageHeader title="Pharmacy queue" subtitle="Issued prescriptions · prepare → ready → dispense" />
      <Card>
        <div className="card-h">
          <h3>Open ({open.length})</h3>
        </div>
        <div style={{ padding: 12, display: 'grid', gap: 10 }}>
          {isLoading ? (
            <p className="muted">Loading…</p>
          ) : open.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 28 }}>
              No open pharmacy orders — new Rx issues appear here automatically
            </p>
          ) : (
            open.map((o) => (
              <div
                key={o.id}
                style={{
                  padding: 14,
                  border: '1px solid var(--color-border)',
                  borderRadius: 10,
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <strong>{o.patientName}</strong>
                    <span className="muted"> · {o.patientPhone}</span>
                  </div>
                  <Badge variant={o.status === 'ready' ? 'success' : 'orange'}>{STATUS_LABEL[o.status] ?? o.status}</Badge>
                </div>
                {o.dx ? <div style={{ fontSize: 13 }}>Dx: {o.dx}</div> : null}
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {o.lines.map((l, i) => (
                    <li key={i}>
                      {l.name}
                      {l.generic ? ` (${l.generic})` : ''} — {l.dose} · {l.duration}
                    </li>
                  ))}
                </ul>
                <div className="muted" style={{ fontSize: 12 }}>
                  {new Date(o.createdAt).toLocaleString()}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {o.status === 'pending' && (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => update.mutate({ id: o.id, status: 'preparing' })}>
                      Start preparing
                    </button>
                  )}
                  {(o.status === 'pending' || o.status === 'preparing') && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => update.mutate({ id: o.id, status: 'ready' })}>
                      Mark ready
                    </button>
                  )}
                  {o.status === 'ready' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => update.mutate({ id: o.id, status: 'dispensed', deductInventory: true })}
                    >
                      Dispense (− stock)
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => update.mutate({ id: o.id, status: 'cancelled' })}>
                    Cancel
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
      {done.length > 0 && (
        <Card style={{ marginTop: 16 }}>
          <div className="card-h">
            <h3>Recent closed</h3>
          </div>
          <div style={{ padding: 12 }}>
            {done.slice(0, 10).map((o) => (
              <div key={o.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--color-border)', fontSize: 13, display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  {o.patientName} · {o.lines.map((l) => l.name).slice(0, 3).join(', ')}
                </span>
                <Badge variant={o.status === 'dispensed' ? 'success' : 'muted'}>{STATUS_LABEL[o.status]}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}
    </AssistantPortal>
  );
}

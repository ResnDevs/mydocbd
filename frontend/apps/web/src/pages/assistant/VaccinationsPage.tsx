import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { apiFetch } from '../../lib/api';

type VaxRow = {
  id: string;
  childName: string;
  vaccine: string;
  dueAt: string;
  overdue: boolean;
  patientName: string;
  patientPhone: string;
};

export default function VaccinationsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['desk-vaccinations'],
    queryFn: async () => {
      const res = await apiFetch<{ items: VaxRow[] }>('/vaccinations?dueDays=30');
      return res.items;
    },
  });

  const mark = useMutation({
    mutationFn: (id: string) => apiFetch(`/vaccinations/${id}`, { method: 'PATCH', body: JSON.stringify({ given: true }) }),
    onSuccess: () => {
      showToast('Marked given');
      void qc.invalidateQueries({ queryKey: ['desk-vaccinations'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  return (
    <AssistantPortal activePage="vaccines" title="Vaccinations">
      <PageHeader title="Vaccination due list" subtitle="BD EPI schedule · next 30 days + overdue" />
      <Card>
        <div className="card-h">
          <h3>Due / overdue ({items.length})</h3>
        </div>
        <div style={{ padding: 12, display: 'grid', gap: 8 }}>
          {isLoading ? (
            <p className="muted">Loading…</p>
          ) : items.length === 0 ? (
            <p className="muted" style={{ textAlign: 'center', padding: 28 }}>
              No doses due — patients create EPI schedules from Health tools
            </p>
          ) : (
            items.map((v) => (
              <div
                key={v.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 12,
                  border: '1px solid var(--color-border)',
                  borderRadius: 10,
                }}
              >
                <div>
                  <strong>
                    {v.vaccine} · {v.childName}
                  </strong>
                  <div style={{ fontSize: 13 }}>
                    {v.patientName} · {v.patientPhone}
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Due {new Date(v.dueAt).toLocaleDateString()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  {v.overdue ? <Badge variant="danger">Overdue</Badge> : <Badge variant="orange">Due</Badge>}
                  <button type="button" className="btn btn-primary btn-sm" disabled={mark.isPending} onClick={() => mark.mutate(v.id)}>
                    Mark given
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </AssistantPortal>
  );
}

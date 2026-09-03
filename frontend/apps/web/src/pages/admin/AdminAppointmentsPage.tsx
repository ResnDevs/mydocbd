import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { useAppointments } from '../../hooks/clinical';

export default function AdminAppointmentsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { data: appointments = [], isLoading, error, refetch } = useAppointments();

  const cancel = useMutation({
    mutationFn: (id: string) => apiFetch(`/appointments/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      showToast('Appointment cancelled');
      void qc.invalidateQueries({ queryKey: ['appointments'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Cancel failed'),
  });

  return (
    <AdminPortal activePage="appointments" title="Appointments">
      <PageHeader title="Appointments" subtitle="View and cancel clinic appointments" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h">
            <h3>Upcoming & recent</h3>
            <Badge>{appointments.length}</Badge>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Patient</th>
                  <th>Chamber</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {appointments.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.time).toLocaleString()}</td>
                    <td>{a.name ?? a.patientId}</td>
                    <td>{a.meta ?? '—'}</td>
                    <td>{a.type}</td>
                    <td>
                      <Badge variant={a.status === 'confirmed' ? 'success' : a.status === 'cancelled' ? 'orange' : 'yellow'}>
                        {a.status}
                      </Badge>
                    </td>
                    <td>
                      {a.status !== 'cancelled' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={cancel.isPending}
                          onClick={() => {
                            if (window.confirm(`Cancel appointment for ${a.name ?? a.patientId}?`)) {
                              cancel.mutate(a.id);
                            }
                          }}
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </PageState>
    </AdminPortal>
  );
}

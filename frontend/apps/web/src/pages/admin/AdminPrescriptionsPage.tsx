import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { Link } from 'react-router-dom';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type RxRow = {
  id: string;
  patientId: string;
  patientName: string;
  dx: string | null;
  status: string;
  lineCount: number;
  issuedAt: string | null;
};

export default function AdminPrescriptionsPage() {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-prescriptions'],
    queryFn: () => apiFetch<{ items: RxRow[]; total: number }>('/admin/prescriptions?limit=100'),
  });
  const rows = data?.items ?? [];

  const voidRx = useMutation({
    mutationFn: (id: string) => apiFetch(`/prescriptions/${id}/void`, { method: 'POST' }),
    onSuccess: () => {
      showToast('Prescription voided');
      void qc.invalidateQueries({ queryKey: ['admin-prescriptions'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Void failed'),
  });

  return (
    <AdminPortal activePage="prescriptions" title="Prescriptions">
      <PageHeader title="Prescriptions" subtitle="Org prescription log — void mistaken issues" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          <div className="card-h">
            <h3>Issued & draft prescriptions</h3>
            <Badge>{data?.total ?? rows.length}</Badge>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Diagnosis</th>
                  <th>Lines</th>
                  <th>Status</th>
                  <th>Issued</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/admin/patients/${r.patientId}`}>{r.patientName}</Link>
                    </td>
                    <td>{r.dx ?? '—'}</td>
                    <td>{r.lineCount}</td>
                    <td>
                      <Badge variant={r.status === 'issued' ? 'success' : r.status === 'voided' ? 'orange' : r.status === 'amended' ? 'muted' : 'yellow'}>
                        {r.status}
                      </Badge>
                    </td>
                    <td>{r.issuedAt ? new Date(r.issuedAt).toLocaleDateString() : '—'}</td>
                    <td>
                      {r.status === 'issued' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={voidRx.isPending}
                          onClick={() => {
                            if (window.confirm(`Void prescription for ${r.patientName}?`)) {
                              voidRx.mutate(r.id);
                            }
                          }}
                        >
                          Void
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

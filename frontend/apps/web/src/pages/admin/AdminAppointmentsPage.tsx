import { Badge, Card, PageHeader } from '@connected-care/ui';
import { AdminPortal } from '../../layouts/AdminPortal';
import { PageState } from '../../components/PageState';
import { useAppointments } from '../../hooks/clinical';

export default function AdminAppointmentsPage() {
  const { data: appointments = [], isLoading, error, refetch } = useAppointments();

  return (
    <AdminPortal activePage="appointments" title="Appointments">
      <PageHeader title="Appointments" subtitle="Read-only schedule for your organization" />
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
                </tr>
              </thead>
              <tbody>
                {appointments.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.time).toLocaleString()}</td>
                    <td>{a.name ?? a.patientId}</td>
                    <td>{a.meta ?? '—'}</td>
                    <td>{a.type}</td>
                    <td><Badge variant={a.status === 'confirmed' ? 'success' : 'yellow'}>{a.status}</Badge></td>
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

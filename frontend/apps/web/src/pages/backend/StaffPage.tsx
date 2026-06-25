import { useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { apiFetch } from '../../lib/api';
import { useStaff } from './hooks';

type StaffRow = { id?: string; name: string; role: string; branch: string; active: boolean; email?: string };

export default function BackendStaffPage() {
  const { data: staff = [], isLoading } = useStaff();
  const { showToast } = useToast();
  const qc = useQueryClient();

  const toggleActive = async (userId: string, active: boolean) => {
    try {
      await apiFetch(`/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !active }),
      });
      qc.invalidateQueries({ queryKey: ['backend-staff'] });
      showToast('User updated');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed');
    }
  };

  return (
    <BackendPortal activePage="staff" title="Staff">
      <PageHeader title="Staff & users" subtitle="Activate/deactivate accounts · PATCH /admin/users/:id" />
      <Card>
        <div className="card-h"><h3>All staff</h3><Badge>{staff.length}</Badge></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Name</th><th>Role</th><th>Email</th><th>Branch</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {(staff as StaffRow[]).map((s, i) => (
                  <tr key={s.id ?? i}>
                    <td>{s.name}</td>
                    <td>{s.role}</td>
                    <td>{s.email ?? '—'}</td>
                    <td>{s.branch}</td>
                    <td><Badge>{s.active ? 'Active' : 'Inactive'}</Badge></td>
                    <td>
                      {s.id && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleActive(s.id!, s.active)}>
                          {s.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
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

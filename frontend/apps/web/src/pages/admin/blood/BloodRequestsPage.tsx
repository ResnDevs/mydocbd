import { Fragment, useEffect, useState } from 'react';
import { Badge, Card, PageHeader, useModal, useToast } from '@connected-care/ui';
import { BloodPortalShell } from '../../../layouts/BloodPortalShell';
import { PageState } from '../../../components/PageState';
import { TablePagination } from '../../../components/TablePagination';
import {
  BLOOD_GROUPS,
  BLOOD_REQUEST_STATUSES,
  BLOOD_STATUS_LABELS,
  BLOOD_URGENCY_LABELS,
  adminListRequests,
  adminUpdateRequest,
  type BloodRequest,
} from '../../../lib/blood';

const STATUS_VARIANT: Record<string, 'yellow' | 'blue' | 'success' | 'muted'> = {
  pending: 'yellow',
  approved: 'blue',
  fulfilled: 'success',
  cancelled: 'muted',
};

export default function BloodRequestsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [data, setData] = useState<{ items: BloodRequest[]; total: number; totalPages: number; page: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const { showToast } = useToast();
  const { confirm } = useModal();

  const load = () => {
    setLoading(true);
    adminListRequests({ page, status, bloodGroup })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e : new Error('Load failed')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [page, status, bloodGroup]);

  const handleStatusChange = async (r: BloodRequest, next: string) => {
    if (next === r.status) return;
    if (next === 'cancelled') {
      const ok = await confirm({
        title: 'Close request',
        body: `Mark the request for ${r.patientName} as closed? This indicates no further action.`,
        confirmLabel: 'Close request',
      });
      if (!ok) return;
    }
    try {
      await adminUpdateRequest(r.id, next);
      showToast(`Request updated — ${BLOOD_STATUS_LABELS[next] ?? next}`);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Update failed');
    }
  };

  return (
    <BloodPortalShell activePage="blood-requests" title="Blood requests">
      <PageHeader
        title="Blood requests"
        subtitle="Need Blood? Knock Us submissions — review, coordinate, fulfill, or close"
      />
      <div className="blood-admin-toolbar">
        <select
          className="input"
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {BLOOD_REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {BLOOD_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label="Filter by blood group"
          value={bloodGroup}
          onChange={(e) => {
            setBloodGroup(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All groups</option>
          {BLOOD_GROUPS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      <PageState loading={loading} error={error} onRetry={load} empty={!data?.items.length} emptyTitle="No requests">
        <Card>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Patient</th>
                  <th>Contact</th>
                  <th>Group</th>
                  <th>Hospital</th>
                  <th>Urgency</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data?.items.map((r) => (
                  <Fragment key={r.id}>
                    <tr>
                      <td>{r.createdAt.slice(0, 10)}</td>
                      <td>{r.patientName}</td>
                      <td>
                        {r.contactPerson}
                        <br />
                        <small>{r.mobile}</small>
                      </td>
                      <td>
                        <Badge variant="danger" dot={false}>
                          {r.bloodGroup}
                        </Badge>{' '}
                        ×{r.bagsNeeded}
                      </td>
                      <td>{r.hospitalName}</td>
                      <td>
                        <Badge variant={r.urgency === 'critical' || r.urgency === 'high' ? 'orange' : 'muted'} dot={false}>
                          {BLOOD_URGENCY_LABELS[r.urgency]?.split(' — ')[0] ?? r.urgency}
                        </Badge>
                      </td>
                      <td>
                        <Badge variant={STATUS_VARIANT[r.status] ?? 'muted'} dot={false}>
                          {BLOOD_STATUS_LABELS[r.status] ?? r.status}
                        </Badge>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                            aria-expanded={expanded === r.id}
                          >
                            {expanded === r.id ? 'Hide' : 'Details'}
                          </button>
                          <select
                            className="input"
                            aria-label={`Update status for ${r.patientName}`}
                            value={r.status}
                            onChange={(e) => void handleStatusChange(r, e.target.value)}
                          >
                            {BLOOD_REQUEST_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {BLOOD_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                    </tr>
                    {expanded === r.id && (
                      <tr>
                        <td colSpan={8}>
                          <div className="blood-request-detail" style={{ padding: '8px 0' }}>
                            <strong>Reason:</strong> {r.reason}
                            {r.hospitalAddress && (
                              <>
                                <br />
                                <strong>Address:</strong> {r.hospitalAddress}
                              </>
                            )}
                            {r.notes && (
                              <>
                                <br />
                                <strong>Notes:</strong> {r.notes}
                              </>
                            )}
                            <br />
                            <strong>ID:</strong> {r.id}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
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

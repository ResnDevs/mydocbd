import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { Link } from 'react-router-dom';
import { BackendPortal } from '../../layouts/BackendPortal';
import { TablePagination } from '../../components/TablePagination';
import { apiFetch, getApiToken } from '../../lib/api';
import { usePrescriptions } from './hooks';

type RxRow = {
  id: string;
  patientId: string;
  patientName: string;
  organizationName: string;
  doctorName: string | null;
  dx: string | null;
  lineCount: number;
  status: string;
  shareToken: string | null;
  issuedAt: string | null;
};

export default function BackendPrescriptionsPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = usePrescriptions(page);
  const rx = (data?.items ?? []) as RxRow[];
  const { showToast } = useToast();
  const qc = useQueryClient();

  const voidRx = useMutation({
    mutationFn: (id: string) => apiFetch(`/prescriptions/${id}/void`, { method: 'POST' }),
    onSuccess: () => {
      showToast('Prescription voided');
      void qc.invalidateQueries({ queryKey: ['backend-prescriptions'] });
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const resend = useMutation({
    mutationFn: (id: string) => apiFetch<{ shareUrl: string }>(`/prescriptions/${id}/resend-sms`, { method: 'POST' }),
    onSuccess: (res) => {
      showToast(`SMS resent · ${res.shareUrl}`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const exportCsv = async () => {
    const token = getApiToken();
    try {
      const res = await fetch('/api/v1/platform/export/prescriptions.csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `platform-prescriptions-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Prescriptions exported');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Export failed');
    }
  };

  return (
    <BackendPortal activePage="prescriptions" title="Prescriptions">
      <PageHeader
        title="Prescriptions"
        subtitle="All prescriptions across organizations"
        actions={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void exportCsv()}>
            Export CSV
          </button>
        }
      />
      <Card>
        <div className="card-h"><h3>Prescription log</h3><Badge>{data?.total ?? rx.length}</Badge></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Diagnosis</th>
                  <th>Lines</th>
                  <th>Status</th>
                  <th>Issued</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rx.map((p) => (
                  <tr key={p.id}>
                    <td>{p.organizationName}</td>
                    <td><Link to={`/backend/patients/${p.patientId}`}>{p.patientName}</Link></td>
                    <td>{p.doctorName ?? '—'}</td>
                    <td>{p.dx ?? '—'}</td>
                    <td>{p.lineCount}</td>
                    <td><Badge>{p.status}</Badge></td>
                    <td>{p.issuedAt ? new Date(p.issuedAt).toLocaleDateString() : '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {p.shareToken && p.status === 'issued' && (
                        <a href={`/rx/${p.shareToken}`} target="_blank" rel="noreferrer" className="btn btn-soft btn-sm">View</a>
                      )}
                      {p.status === 'issued' && (
                        <>
                          <button type="button" className="btn btn-ghost btn-sm" disabled={resend.isPending} onClick={() => resend.mutate(p.id)}>Resend SMS</button>
                          <button type="button" className="btn btn-ghost btn-sm" disabled={voidRx.isPending} onClick={() => voidRx.mutate(p.id)}>Void</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && (
          <TablePagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
        )}
      </Card>
    </BackendPortal>
  );
}

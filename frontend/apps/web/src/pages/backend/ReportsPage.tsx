import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { TablePagination } from '../../components/TablePagination';
import { getApiToken } from '../../lib/api';
import { useReports } from './hooks';

type ReportRow = {
  id: string;
  type: string;
  labSource: string | null;
  patientId: string;
  patientName: string;
  organizationName: string;
  uploadedByName: string | null;
  createdAt: string;
  url: string;
};

async function openReportFile(id: string, showToast: (msg: string) => void) {
  const token = getApiToken();
  try {
    const res = await fetch(`/api/v1/reports/${id}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Could not open report');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch (e) {
    showToast(e instanceof Error ? e.message : 'Could not open report');
  }
}

export default function BackendReportsPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useReports(page);
  const reports = (data?.items ?? []) as ReportRow[];
  const { showToast } = useToast();

  return (
    <BackendPortal activePage="reports" title="Reports">
      <PageHeader title="Patient reports" subtitle="All uploaded lab results and imaging across organizations" />
      <Card>
        <div className="card-h"><h3>Report uploads</h3><Badge>{data?.total ?? reports.length}</Badge></div>
        {isLoading ? (
          <p style={{ padding: 20 }}>Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Patient</th>
                  <th>Type</th>
                  <th>Lab / source</th>
                  <th>Uploaded by</th>
                  <th>Upload date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td>{r.organizationName}</td>
                    <td><Link to={`/backend/patients/${r.patientId}`}>{r.patientName}</Link></td>
                    <td>{r.type}</td>
                    <td>{r.labSource ?? '—'}</td>
                    <td>{r.uploadedByName ?? '—'}</td>
                    <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button type="button" className="btn btn-soft btn-sm" onClick={() => void openReportFile(r.id, showToast)}>
                        View
                      </button>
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

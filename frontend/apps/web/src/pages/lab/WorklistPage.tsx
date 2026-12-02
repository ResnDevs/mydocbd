import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Barcode, TriangleAlert } from 'lucide-react';
import { Badge, PageHeader, Tabs, useToast } from '@connected-care/ui';
import { LabPortal } from '../../layouts/LabPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

interface WorklistRow {
  id: string;
  status: string;
  createdAt: string;
  homeCollection: boolean;
  patient: { id: string; name: string; age: number; sex: string; phone: string };
  accession: string | null;
  collectedAt: string | null;
  itemCount: number;
  items: Array<{ id: string; name: string }>;
  resulted: number;
  verified: number;
  abnormalCount: number;
  verifiedAt: string | null;
  releasedAt: string | null;
  reportVersion: number;
  sampleRejected: boolean;
}

const FILTERS = [
  { id: 'open', label: 'Open' },
  { id: 'sample_collected', label: 'On the bench' },
  { id: 'resulted', label: 'Awaiting verification' },
  { id: 'verified', label: 'Awaiting release' },
  { id: 'completed', label: 'Released' },
] as const;

type FilterId = (typeof FILTERS)[number]['id'];

const STATUS_VARIANT: Record<string, 'blue' | 'orange' | 'yellow' | 'success' | 'muted'> = {
  requested: 'yellow',
  scheduled: 'yellow',
  sample_collected: 'blue',
  resulted: 'orange',
  verified: 'blue',
  completed: 'success',
  cancelled: 'muted',
};

/**
 * The bench worklist.
 *
 * Ordered oldest-first, because a diagnostic centre works a queue and the thing
 * that has waited longest is the thing that is late. Defaults to open work — a
 * lab screen listing yesterday's released orders is a screen nobody reads.
 */
export default function LabWorklistPage({ portal = 'lab' }: { portal?: 'lab' | 'org' }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<FilterId>('open');

  const { data = [], isLoading, error, refetch } = useQuery<WorklistRow[]>({
    queryKey: ['lab-worklist', filter],
    queryFn: () => apiFetch(`/lab/worklist${filter === 'open' ? '' : `?status=${filter}`}`),
    refetchInterval: 20_000,
  });

  const accession = useMutation({
    mutationFn: (orderId: string) =>
      apiFetch<{ accession: string }>(`/lab/orders/${orderId}/specimen`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['lab-worklist'] });
      showToast(`Accession ${res.accession} — label the tube now`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not accession this sample'),
  });

  const orderBase = portal === 'org' ? '/org/lab/orders' : '/lab/orders';
  const body = (
    <>
      <PageHeader
        title="Bench worklist"
        subtitle={`${data.length} order${data.length === 1 ? '' : 's'} · oldest first`}
      />

      <Tabs
        items={FILTERS.map((f) => ({ id: f.id, label: f.label }))}
        value={filter}
        onChange={(id) => setFilter(id as FilterId)}
        label="Worklist filter"
      />

      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div className="cc-table-wrap lab-worklist">
          <table className="cc-table responsive">
            <caption className="cc-sr-only">Laboratory worklist</caption>
            <thead>
              <tr>
                <th scope="col">Accession</th>
                <th scope="col">Patient</th>
                <th scope="col">Tests</th>
                <th scope="col">Status</th>
                <th scope="col">Progress</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {data.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <p className="qrow-empty">Nothing in this bucket.</p>
                  </td>
                </tr>
              )}
              {data.map((row) => (
                <tr key={row.id}>
                  <td data-label="Accession">
                    {row.accession ? (
                      <code className="lab-accession">{row.accession}</code>
                    ) : (
                      <span className="muted">not collected</span>
                    )}
                  </td>
                  <td data-label="Patient">
                    <div className="desk-name">{row.patient.name}</div>
                    <div className="desk-meta">
                      {row.patient.age}
                      {row.patient.sex} · {row.patient.phone}
                      {row.homeCollection ? ' · home collection' : ''}
                    </div>
                  </td>
                  <td data-label="Tests">
                    <div className="lab-tests">
                      {row.items.slice(0, 3).map((i) => (
                        <span key={i.id} className="chip lab-test-chip">
                          {i.name}
                        </span>
                      ))}
                      {row.items.length > 3 && <span className="muted">+{row.items.length - 3}</span>}
                    </div>
                  </td>
                  <td data-label="Status">
                    <Badge variant={STATUS_VARIANT[row.status] ?? 'muted'}>{row.status.replace(/_/g, ' ')}</Badge>
                    {row.sampleRejected && !row.verifiedAt && (
                      <span className="lab-abnormal">
                        <TriangleAlert size={12} aria-hidden /> sample rejected
                      </span>
                    )}
                    {row.abnormalCount > 0 && (
                      <span className="lab-abnormal">
                        <TriangleAlert size={12} aria-hidden /> {row.abnormalCount} abnormal
                      </span>
                    )}
                  </td>
                  <td data-label="Progress" className="num">
                    {row.releasedAt ? (
                      <span className="lab-released">released{row.reportVersion > 1 ? ` · v${row.reportVersion}` : ''}</span>
                    ) : row.verifiedAt ? (
                      <span className="muted">verified, held</span>
                    ) : (
                      `${row.resulted}/${row.itemCount}`
                    )}
                  </td>
                  <td className="cell-act">
                    {!row.accession ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={accession.isPending}
                        onClick={() => accession.mutate(row.id)}
                      >
                        <Barcode size={14} aria-hidden /> Accession
                      </button>
                    ) : (
                      <Link to={`${orderBase}/${row.id}`} className="btn btn-soft btn-sm">
                        {row.verifiedAt ? 'View' : 'Enter results'}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PageState>
    </>
  );

  if (portal === 'org') {
    return (
      <OrgPortal activePage="worklist" title="Lab & pathology">
        {body}
      </OrgPortal>
    );
  }
  return (
    <LabPortal activePage="worklist" title="Worklist" breadcrumb="Worklist">
      {body}
    </LabPortal>
  );
}

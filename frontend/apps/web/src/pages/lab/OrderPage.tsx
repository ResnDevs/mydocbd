import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, Save, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { LabPortal } from '../../layouts/LabPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

interface Expected {
  analyte: string;
  unit: string | null;
  refText: string | null;
  testId: string | null;
  orderItemId: string;
}
interface ResultRow {
  id: string;
  analyte: string;
  value: string;
  unit: string | null;
  refText: string | null;
  abnormal: 'low' | 'high' | null;
  verifiedAt: string | null;
}
interface OrderPayload {
  id: string;
  status: string;
  createdAt: string;
  verifiedAt: string | null;
  patient: { id: string; name: string; age: number; sex: string; phone: string; blood: string };
  accession: string | null;
  items: Array<{ id: string; name: string; priceBdt: number }>;
  expected: Expected[];
  results: ResultRow[];
}

interface Draft {
  analyte: string;
  value: string;
  unit: string;
  refText: string | null;
  testId: string | null;
  orderItemId: string;
}

/**
 * Result entry and verification for one order.
 *
 * Two things are deliberate. Reference ranges are shown but never sent — the
 * server resolves them from the catalogue against this patient's sex and age,
 * so a bench operator cannot submit a range that makes an abnormal value look
 * normal. And verification is one-way: once signed, results are immutable and
 * only then does anything reach the patient or the referring doctor.
 */
export default function LabOrderPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [draft, setDraft] = useState<Draft[]>([]);

  const { data, isLoading, error, refetch } = useQuery<OrderPayload>({
    queryKey: ['lab-order', id],
    queryFn: () => apiFetch(`/lab/orders/${id}`),
    enabled: !!id,
  });

  useEffect(() => {
    if (!data) return;
    // Seed from what has already been entered, else from the expected analytes.
    if (data.results.length > 0) {
      setDraft(
        data.results.map((r) => ({
          analyte: r.analyte,
          value: r.value,
          unit: r.unit ?? '',
          refText: r.refText,
          testId: null,
          orderItemId: data.expected[0]?.orderItemId ?? '',
        })),
      );
    } else {
      setDraft(
        data.expected.map((e) => ({
          analyte: e.analyte,
          value: '',
          unit: e.unit ?? '',
          refText: e.refText,
          testId: e.testId,
          orderItemId: e.orderItemId,
        })),
      );
    }
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/lab/orders/${id}/results`, {
        method: 'PUT',
        body: JSON.stringify({
          results: draft
            .filter((d) => d.value.trim())
            .map((d) => ({
              analyte: d.analyte,
              value: d.value.trim(),
              unit: d.unit || undefined,
              testId: d.testId ?? undefined,
              orderItemId: d.orderItemId || undefined,
            })),
        }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['lab-order', id] });
      void qc.invalidateQueries({ queryKey: ['lab-worklist'] });
      showToast('Results saved — not released until verified');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not save results'),
  });

  const verify = useMutation({
    mutationFn: () => apiFetch<{ released: number }>(`/lab/orders/${id}/verify`, { method: 'POST' }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['lab-order', id] });
      void qc.invalidateQueries({ queryKey: ['lab-worklist'] });
      showToast(`Verified — ${res.released} result${res.released === 1 ? '' : 's'} released`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not verify'),
  });

  const verified = Boolean(data?.verifiedAt);
  const filled = draft.filter((d) => d.value.trim()).length;

  return (
    <LabPortal activePage="worklist" title="Lab order" breadcrumb="Worklist > Order">
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <PageHeader
              title={data.patient.name}
              subtitle={`${data.patient.age}${data.patient.sex} · ${data.patient.blood} · ${data.patient.phone}${
                data.accession ? ` · ${data.accession}` : ''
              }`}
              actions={
                <>
                  <Link to="/lab" className="btn btn-ghost">
                    Back to worklist
                  </Link>
                  {!verified && (
                    <button
                      type="button"
                      className="btn btn-soft"
                      disabled={save.isPending || filled === 0}
                      onClick={() => save.mutate()}
                    >
                      <Save size={15} aria-hidden /> Save {filled}
                    </button>
                  )}
                  {!verified && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={verify.isPending || data.results.length === 0}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Verify and release these results?\n\nOnce signed they cannot be edited, and they become visible to the patient and the referring doctor.',
                          )
                        ) {
                          verify.mutate();
                        }
                      }}
                    >
                      <ShieldCheck size={15} aria-hidden /> Verify &amp; release
                    </button>
                  )}
                </>
              }
            />

            {verified ? (
              <div className="lab-verified-banner" role="status">
                <CheckCircle2 size={16} aria-hidden />
                <span>
                  Verified {new Date(data.verifiedAt as string).toLocaleString()} — released to the patient and the
                  referring doctor. Results are now locked.
                </span>
              </div>
            ) : (
              <div className="rr-warn">
                <TriangleAlert size={14} aria-hidden />
                <span>
                  Nothing here is visible to the patient or the referring doctor until it is verified. Reference
                  ranges shown are the ones for this patient’s age and sex.
                </span>
              </div>
            )}

            <Card>
              <div className="card-h">
                <h3>Results</h3>
                <Badge variant={verified ? 'success' : 'orange'}>
                  {verified ? 'Verified' : `${filled} of ${draft.length} entered`}
                </Badge>
              </div>
              <div className="cc-table-wrap">
                <table className="cc-table lab-results">
                  <caption className="cc-sr-only">Result entry for {data.patient.name}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Analyte</th>
                      <th scope="col">Result</th>
                      <th scope="col">Unit</th>
                      <th scope="col">Reference</th>
                      <th scope="col">Flag</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.map((row, i) => {
                      const saved = data.results.find((r) => r.analyte === row.analyte);
                      return (
                        <tr key={`${row.analyte}-${i}`}>
                          <td>{row.analyte}</td>
                          <td>
                            <label className="cc-sr-only" htmlFor={`v-${i}`}>
                              Result for {row.analyte}
                            </label>
                            <input
                              id={`v-${i}`}
                              className={`input rr-in rr-in-value${saved?.abnormal ? ' abnormal' : ''}`}
                              value={row.value}
                              disabled={verified}
                              onChange={(e) =>
                                setDraft((d) => d.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))
                              }
                            />
                          </td>
                          <td className="muted">{row.unit || '—'}</td>
                          <td className="rr-ref">{row.refText ?? saved?.refText ?? '—'}</td>
                          <td>
                            {saved?.abnormal ? (
                              <span className={`rr-flag ${saved.abnormal}`}>
                                {saved.abnormal === 'low' ? '▼ low' : '▲ high'}
                              </span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {draft.length === 0 && (
                      <tr>
                        <td colSpan={5}>
                          <p className="qrow-empty">
                            No analytes on this order. Add tests from the catalogue to the order first.
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {verified && (
                <p className="lab-locked">
                  <Lock size={12} aria-hidden /> Locked after verification. Corrections require a new order.
                </p>
              )}
            </Card>
          </>
        )}
      </PageState>
    </LabPortal>
  );
}

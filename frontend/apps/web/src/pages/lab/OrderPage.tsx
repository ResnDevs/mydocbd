import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FilePen, Lock, Save, Send, ShieldCheck, TriangleAlert, XCircle } from 'lucide-react';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { LabPortal } from '../../layouts/LabPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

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
  testId: string | null;
  orderItemId: string | null;
  verifiedAt: string | null;
}
interface SpecimenRow {
  id: string;
  accession: string;
  specimenType: string;
  collectedAt: string | null;
  receivedAt: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
}
interface OrderPayload {
  id: string;
  status: string;
  createdAt: string;
  verifiedAt: string | null;
  releasedAt: string | null;
  reportVersion: number;
  patient: { id: string; name: string; age: number; sex: string; phone: string; blood: string };
  accession: string | null;
  specimens: SpecimenRow[];
  items: Array<{ id: string; name: string; priceBdt: number }>;
  expected: Expected[];
  qcAlerts: Array<{ testId: string; test: string; level: number; lotNo: string; rule: string | null; at: string }>;
  results: ResultRow[];
  amendments: Array<{ version: number; reason: string; amendedByName: string; at: string; replaced: ResultRow[] }>;
}

interface Draft {
  analyte: string;
  value: string;
  unit: string;
  refText: string | null;
  testId: string | null;
  orderItemId: string;
}

const when = (iso: string) => new Date(iso).toLocaleString();

/**
 * Result entry, verification, release and correction for one order.
 *
 * Reference ranges are shown but never sent — the server resolves them from
 * the catalogue against this patient's sex and age, so a bench operator cannot
 * submit a range that makes an abnormal value look normal.
 *
 * Signing and sending are two steps that one person may hold together: a
 * verifier who may release does both at once, one who may not leaves the
 * report waiting. A signed report is never edited; a wrong one is corrected by
 * a new version that says why, and the version it replaced stays on this page.
 */
export default function LabOrderPage({ portal = 'lab' }: { portal?: 'lab' | 'org' }) {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { can } = useMyPermissions();
  const [draft, setDraft] = useState<Draft[]>([]);
  // Correcting a signed report: the same grid, unlocked, with a reason.
  const [amending, setAmending] = useState(false);
  const [reason, setReason] = useState('');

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
          // The saved row's own test and order line. These were dropped here,
          // so saving a second time sent no test: the server could not look up
          // a range, and the flags and reference ranges disappeared.
          testId: r.testId,
          orderItemId: r.orderItemId ?? '',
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

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['lab-order', id] });
    void qc.invalidateQueries({ queryKey: ['lab-worklist'] });
  };
  const failed = (fallback: string) => (e: unknown) => showToast(e instanceof Error ? e.message : fallback);
  const entered = () =>
    draft
      .filter((d) => d.value.trim())
      .map((d) => ({
        analyte: d.analyte,
        value: d.value.trim(),
        unit: d.unit || undefined,
        testId: d.testId ?? undefined,
        orderItemId: d.orderItemId || undefined,
      }));

  const save = useMutation({
    mutationFn: () => apiFetch(`/lab/orders/${id}/results`, { method: 'PUT', body: JSON.stringify({ results: entered() }) }),
    onSuccess: () => {
      refresh();
      showToast('Results saved — not released until verified');
    },
    onError: failed('Could not save results'),
  });

  const verify = useMutation({
    mutationFn: (hold: boolean) =>
      apiFetch<{ released: number; status: string }>(`/lab/orders/${id}/verify`, { method: 'POST', body: JSON.stringify({ hold }) }),
    onSuccess: (res) => {
      refresh();
      showToast(res.released > 0 ? `Verified and released — ${res.released} result${res.released === 1 ? '' : 's'}` : 'Verified — waiting to be released');
    },
    onError: failed('Could not verify'),
  });

  const release = useMutation({
    mutationFn: () => apiFetch(`/lab/orders/${id}/release`, { method: 'POST' }),
    onSuccess: () => {
      refresh();
      showToast('Released to the patient and the referring doctor');
    },
    onError: failed('Could not release'),
  });

  const amend = useMutation({
    mutationFn: () =>
      apiFetch<{ version: number; released: boolean }>(`/lab/orders/${id}/amend`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim(), results: entered() }),
      }),
    onSuccess: (res) => {
      setAmending(false);
      setReason('');
      refresh();
      showToast(res.released ? `Version ${res.version} released — the patient and doctor now see the correction` : `Version ${res.version} signed — still waiting to be released`);
    },
    onError: failed('Could not correct the report'),
  });

  const reject = useMutation({
    mutationFn: ({ specimenId, why }: { specimenId: string; why: string }) =>
      apiFetch(`/lab/specimens/${specimenId}/reject`, { method: 'POST', body: JSON.stringify({ reason: why }) }),
    onSuccess: () => {
      refresh();
      showToast('Sample rejected — another must be collected');
    },
    onError: failed('Could not reject the sample'),
  });

  const verified = Boolean(data?.verifiedAt);
  const released = Boolean(data?.releasedAt);
  const locked = verified && !amending;
  const filled = draft.filter((d) => d.value.trim()).length;
  const sampleRejected = Boolean(data && data.specimens.length > 0 && data.specimens.every((s) => s.rejectedAt));

  const worklistPath = portal === 'org' ? '/org/lab' : '/lab';
  const body = (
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
                  <Link to={worklistPath} className="btn btn-ghost">
                    Back to worklist
                  </Link>
                  {!verified && (
                    <button
                      type="button"
                      className="btn btn-soft"
                      disabled={save.isPending || filled === 0 || sampleRejected}
                      onClick={() => save.mutate()}
                    >
                      <Save size={15} aria-hidden /> Save {filled}
                    </button>
                  )}
                  {!verified && can('result:verify') && can('result:release') && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      disabled={verify.isPending || data.results.length === 0}
                      onClick={() => {
                        if (window.confirm('Verify these results and hold the report?\n\nOnce signed they cannot be edited. Nobody outside the lab sees the report until it is released.')) {
                          verify.mutate(true);
                        }
                      }}
                    >
                      Verify &amp; hold
                    </button>
                  )}
                  {!verified && can('result:verify') && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={verify.isPending || data.results.length === 0}
                      onClick={() => {
                        const message = can('result:release')
                          ? 'Verify and release these results?\n\nOnce signed they cannot be edited, and they become visible to the patient and the referring doctor.'
                          : 'Verify these results?\n\nOnce signed they cannot be edited. The report then waits for someone who may release it.';
                        if (window.confirm(message)) verify.mutate(false);
                      }}
                    >
                      <ShieldCheck size={15} aria-hidden /> {can('result:release') ? 'Verify & release' : 'Verify'}
                    </button>
                  )}
                  {verified && !released && can('result:release') && !amending && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={release.isPending}
                      onClick={() => {
                        if (window.confirm('Release this report?\n\nIt becomes visible to the patient and the referring doctor.')) release.mutate();
                      }}
                    >
                      <Send size={15} aria-hidden /> Release
                    </button>
                  )}
                  {verified && can('result:amend') && !amending && (
                    <button type="button" className="btn btn-soft" onClick={() => setAmending(true)}>
                      <FilePen size={15} aria-hidden /> Correct report
                    </button>
                  )}
                </>
              }
            />

            {data.qcAlerts.length > 0 && (
              <div className="rr-warn" role="alert">
                <TriangleAlert size={14} aria-hidden />
                <span>
                  Quality control is out for{' '}
                  {data.qcAlerts.map((a) => `${a.test} (level ${a.level}, lot ${a.lotNo}, ${a.rule ?? 'rejected'})`).join('; ')}. The
                  latest control run was rejected. Whether to report patient results before a control passes is the laboratory
                  director’s decision; this page does not stop you.
                </span>
              </div>
            )}

            {sampleRejected && !verified && (
              <div className="rr-warn" role="alert">
                <XCircle size={14} aria-hidden />
                <span>The sample for this order was rejected. Results cannot be entered until another is collected.</span>
              </div>
            )}

            {released ? (
              <div className="lab-verified-banner" role="status">
                <CheckCircle2 size={16} aria-hidden />
                <span>
                  Released {when(data.releasedAt as string)} to the patient and the referring doctor
                  {data.reportVersion > 1 ? ` — version ${data.reportVersion}, corrected` : ''}. Results are locked.
                </span>
              </div>
            ) : verified ? (
              <div className="rr-warn" role="status">
                <Lock size={14} aria-hidden />
                <span>
                  Verified {when(data.verifiedAt as string)} and <strong>not yet released</strong>. Nobody outside the lab can
                  see this report until someone with release authority sends it out.
                </span>
              </div>
            ) : (
              <div className="rr-warn">
                <TriangleAlert size={14} aria-hidden />
                <span>
                  Nothing here is visible to the patient or the referring doctor until it is verified and released.
                  Reference ranges shown are the ones for this patient’s age and sex.
                </span>
              </div>
            )}

            {amending && (
              <Card>
                <div className="card-h">
                  <h3>Correcting version {data.reportVersion}</h3>
                  <Badge variant="orange">becomes version {data.reportVersion + 1}</Badge>
                </div>
                <p className="lab-note">
                  Change the values below. The version you are replacing is kept as it was signed, marked superseded.
                  {released ? ' This report has been released, so the correction goes out as soon as you sign it.' : ''}
                </p>
                <div className="lab-form">
                  <label className="field">
                    <span>Why is this report being corrected?</span>
                    <input className="input" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. decimal point misplaced on entry" />
                  </label>
                </div>
                <div className="lab-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={amend.isPending || reason.trim().length < 3 || filled === 0}
                    onClick={() => {
                      if (window.confirm(`Sign version ${data.reportVersion + 1}?\n\nYou are signing the corrected results as their verifier.`)) amend.mutate();
                    }}
                  >
                    <ShieldCheck size={15} aria-hidden /> Sign correction
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setAmending(false);
                      setReason('');
                      void refetch();
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </Card>
            )}

            <Card>
              <div className="card-h">
                <h3>Results{data.reportVersion > 1 ? ` — version ${data.reportVersion}` : ''}</h3>
                <Badge variant={released ? 'success' : verified ? 'blue' : 'orange'}>
                  {amending ? 'Correcting' : released ? 'Released' : verified ? 'Verified, held' : `${filled} of ${draft.length} entered`}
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
                              disabled={locked || sampleRejected}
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
              {locked && (
                <p className="lab-locked">
                  <Lock size={12} aria-hidden /> Locked after verification. A wrong result is corrected by a new version of the
                  report, never edited.
                </p>
              )}
            </Card>

            {data.amendments.length > 0 && (
              <Card>
                <div className="card-h">
                  <h3>Earlier versions</h3>
                  <Badge variant="muted">{data.amendments.length} correction{data.amendments.length === 1 ? '' : 's'}</Badge>
                </div>
                {[...data.amendments].reverse().map((a) => (
                  <div key={a.version} className="lab-version">
                    <p>
                      <strong>Version {a.version - 1}</strong> was replaced on {when(a.at)} by {a.amendedByName}: {a.reason}
                    </p>
                    <p className="muted">
                      As signed: {a.replaced.map((r) => `${r.analyte} ${r.value}${r.unit ? ` ${r.unit}` : ''}`).join(' · ') || '—'}
                    </p>
                  </div>
                ))}
              </Card>
            )}

            {data.specimens.length > 0 && (
              <Card>
                <div className="card-h">
                  <h3>Samples</h3>
                </div>
                <div className="cc-table-wrap">
                  <table className="cc-table responsive">
                    <caption className="cc-sr-only">Samples taken for this order</caption>
                    <thead>
                      <tr>
                        <th scope="col">Accession</th>
                        <th scope="col">Type</th>
                        <th scope="col">Collected</th>
                        <th scope="col">Received</th>
                        <th scope="col">Status</th>
                        <th scope="col" />
                      </tr>
                    </thead>
                    <tbody>
                      {data.specimens.map((s) => (
                        <tr key={s.id}>
                          <td data-label="Accession">
                            <code className="lab-accession">{s.accession}</code>
                          </td>
                          <td data-label="Type">{s.specimenType}</td>
                          <td data-label="Collected">{s.collectedAt ? when(s.collectedAt) : '—'}</td>
                          <td data-label="Received">{s.receivedAt ? when(s.receivedAt) : <span className="muted">not at the bench yet</span>}</td>
                          <td data-label="Status">
                            {s.rejectedAt ? <Badge variant="orange">Rejected: {s.rejectReason}</Badge> : <Badge variant="success">Accepted</Badge>}
                          </td>
                          <td className="cell-act">
                            {!s.rejectedAt && !verified && can('specimen:receive') && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={reject.isPending}
                                onClick={() => {
                                  const why = window.prompt('Why is this sample rejected? (haemolysed, clotted, insufficient, wrong tube, unlabelled…)');
                                  if (why && why.trim().length >= 3) reject.mutate({ specimenId: s.id, why: why.trim() });
                                }}
                              >
                                Reject
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}
      </PageState>
  );

  if (portal === 'org') {
    return (
      <OrgPortal activePage="worklist" title="Lab order">
        {body}
      </OrgPortal>
    );
  }
  return (
    <LabPortal activePage="worklist" title="Lab order" breadcrumb="Worklist > Order">
      {body}
    </LabPortal>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { LabPortal } from '../../layouts/LabPortal';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { useMyPermissions } from '../../hooks/roles';

type Run = { id: string; value: number; z: number; verdict: 'accept' | 'warning' | 'reject'; rule: string | null; note: string | null; recordedByName: string; at: string };
type Lot = {
  id: string;
  testId: string;
  test: string;
  testCode: string;
  unit: string | null;
  level: number;
  lotNo: string;
  mean: number;
  sd: number;
  expiresAt: string | null;
  expired: boolean;
  active: boolean;
  runs: number;
  latest: Run | null;
};
type CatalogueTest = { id: string; code: string; name: string; isPanel: boolean };

const LEVEL = ['', 'Low', 'Normal', 'High'];
const VARIANT = { accept: 'success', warning: 'yellow', reject: 'orange' } as const;
const LABEL = { accept: 'In control', warning: 'Warning', reject: 'Rejected' } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * A Levey-Jennings strip: each run placed by how many SDs it sits from the
 * lot's mean, between -4 and +4. Read with the table below it, which gives
 * every value in figures -- the strip shows the pattern, not the numbers.
 */
function Chart({ runs }: { runs: Run[] }) {
  const y = (z: number) => `${50 - Math.max(-4, Math.min(4, z)) * 12.5}%`;
  return (
    <div className="lab-lj" role="img" aria-label={`Control chart of the last ${runs.length} runs; the values are in the table below`}>
      {[3, 2, 1, 0, -1, -2, -3].map((z) => (
        <div key={z} className={`lab-lj-line${z === 0 ? ' mean' : ''}`} style={{ top: y(z) }}>
          <span>{z === 0 ? 'mean' : `${z > 0 ? '+' : ''}${z} SD`}</span>
        </div>
      ))}
      {runs.map((r, i) => (
        <div
          key={r.id}
          className={`lab-lj-dot ${r.verdict}`}
          style={{ top: y(r.z), left: `${12 + ((i + 0.5) / Math.max(runs.length, 1)) * 86}%` }}
          title={`${r.value} (${r.z > 0 ? '+' : ''}${r.z} SD) — ${LABEL[r.verdict]}${r.rule ? `, ${r.rule}` : ''}`}
        />
      ))}
    </div>
  );
}

/** One lot: its chart, its runs, and the form that records the next one. */
function LotDetail({ lot, canRecord }: { lot: Lot; canRecord: boolean }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const detail = useQuery({ queryKey: ['lab-qc-runs', lot.id], queryFn: () => apiFetch<{ runs: Run[] }>(`/lab/qc/runs?lotId=${lot.id}`) });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['lab-qc-runs', lot.id] });
    void qc.invalidateQueries({ queryKey: ['lab-qc-lots'] });
  };

  const record = useMutation({
    mutationFn: () => apiFetch<Run>('/lab/qc/runs', { method: 'POST', body: JSON.stringify({ lotId: lot.id, value: Number(value), note: note.trim() || undefined }) }),
    onSuccess: (run) => {
      setValue('');
      setNote('');
      refresh();
      showToast(run.verdict === 'accept' ? 'In control' : run.verdict === 'warning' ? `Warning (${run.rule}): inspect before reporting` : `Rejected (${run.rule}): the run is out of control`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not record the run'),
  });
  const retire = useMutation({
    mutationFn: () => apiFetch(`/lab/qc/lots/${lot.id}`, { method: 'PATCH', body: JSON.stringify({ active: false }) }),
    onSuccess: () => {
      refresh();
      showToast('Lot retired');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not retire the lot'),
  });

  const runs = detail.data?.runs ?? [];
  const usable = lot.active && !lot.expired;
  return (
    <Card>
      <div className="card-h">
        <h3>
          {lot.test} — {LEVEL[lot.level]} control, lot {lot.lotNo}
        </h3>
        {canRecord && lot.active && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={retire.isPending}
            onClick={() => {
              if (window.confirm(`Retire lot ${lot.lotNo}?\n\nIts runs are kept. No further run can be recorded on it.`)) retire.mutate();
            }}
          >
            Retire lot
          </button>
        )}
      </div>
      <p className="lab-note">
        Mean {lot.mean}
        {lot.unit ? ` ${lot.unit}` : ''}, SD {lot.sd}
        {lot.expiresAt ? ` · expires ${day(lot.expiresAt)}` : ''}. Judged by the Westgard rules for one control level followed run
        after run (1-2s warns; 1-3s, 2-2s, R-4s, 4-1s and 10x reject). Rules that compare two levels within one run are not applied.
      </p>
      <PageState loading={detail.isLoading} error={detail.error} onRetry={() => detail.refetch()}>
        {runs.length > 0 && <Chart runs={runs.slice(-30)} />}
        {canRecord && usable && (
          <form
            className="lab-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim() !== '' && Number.isFinite(Number(value))) record.mutate();
            }}
          >
            <label className="field">
              <span>Control value{lot.unit ? ` (${lot.unit})` : ''}</span>
              <input className="input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
            </label>
            <label className="field">
              <span>Note (optional)</span>
              <input className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="new reagent pack, after calibration…" />
            </label>
            <button type="submit" className="btn btn-primary" disabled={record.isPending || value.trim() === '' || !Number.isFinite(Number(value))}>
              Record run
            </button>
          </form>
        )}
        {!usable && <p className="lab-note">{lot.expired ? 'This lot has expired; no run can be recorded on it.' : 'This lot is retired.'}</p>}
        <div className="cc-table-wrap">
          <table className="cc-table responsive">
            <caption className="cc-sr-only">Control runs on lot {lot.lotNo}, newest first</caption>
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Value</th>
                <th scope="col">From mean</th>
                <th scope="col">Verdict</th>
                <th scope="col">By</th>
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {runs.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <p className="qrow-empty">No run recorded on this lot yet.</p>
                  </td>
                </tr>
              )}
              {[...runs].reverse().map((r) => (
                <tr key={r.id}>
                  <td data-label="When">{new Date(r.at).toLocaleString()}</td>
                  <td data-label="Value" className="num">
                    {r.value}
                  </td>
                  <td data-label="From mean" className="num">
                    {r.z > 0 ? '+' : ''}
                    {r.z} SD
                  </td>
                  <td data-label="Verdict">
                    <Badge variant={VARIANT[r.verdict]}>
                      {LABEL[r.verdict]}
                      {r.rule ? ` · ${r.rule}` : ''}
                    </Badge>
                  </td>
                  <td data-label="By">{r.recordedByName}</td>
                  <td data-label="Note">{r.note ?? <span className="muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PageState>
    </Card>
  );
}

/**
 * Quality control: the control lots the bench runs, whether each is in
 * control, and the runs behind that.
 *
 * A rejected control is evidence, not a lock. It is shown on the worksheet of
 * that test's orders; deciding what happens to patient results in the
 * meantime belongs to the laboratory director.
 */
export default function LabQcPage({ portal = 'lab' }: { portal?: 'lab' | 'org' }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { can } = useMyPermissions();
  const canRecord = can('labqc:record');
  const [selected, setSelected] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [form, setForm] = useState({ testId: '', level: '2', lotNo: '', mean: '', sd: '', expiresAt: '' });

  const lots = useQuery({ queryKey: ['lab-qc-lots', showAll], queryFn: () => apiFetch<{ lots: Lot[] }>(`/lab/qc/lots${showAll ? '?all=true' : ''}`) });
  const tests = useQuery({ queryKey: ['lab-tests'], queryFn: () => apiFetch<CatalogueTest[]>('/lab/tests'), enabled: canRecord });

  const create = useMutation({
    mutationFn: () =>
      apiFetch<Lot>('/lab/qc/lots', {
        method: 'POST',
        body: JSON.stringify({
          testId: form.testId,
          level: Number(form.level),
          lotNo: form.lotNo.trim(),
          mean: Number(form.mean),
          sd: Number(form.sd),
          expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : undefined,
        }),
      }),
    onSuccess: (lot) => {
      setForm({ testId: '', level: '2', lotNo: '', mean: '', sd: '', expiresAt: '' });
      setSelected(lot.id);
      void qc.invalidateQueries({ queryKey: ['lab-qc-lots'] });
      showToast(`Lot ${lot.lotNo} set up`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not set up the lot'),
  });

  const rows = lots.data?.lots ?? [];
  const out = rows.filter((l) => l.latest?.verdict === 'reject' && l.active).length;
  const current = rows.find((l) => l.id === selected) ?? null;
  const ready = form.testId && form.lotNo.trim() && Number.isFinite(Number(form.mean)) && form.mean !== '' && Number(form.sd) > 0;
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const body = (
    <>
      <PageHeader
        title="Quality control"
        subtitle={rows.length === 0 ? 'No control lots set up' : `${rows.length} lot${rows.length === 1 ? '' : 's'} · ${out === 0 ? 'none out of control' : `${out} out of control`}`}
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Hide retired lots' : 'Show retired lots'}
          </button>
        }
      />

      <PageState loading={lots.isLoading} error={lots.error} onRetry={() => lots.refetch()}>
        <Card>
          <div className="cc-table-wrap">
            <table className="cc-table responsive">
              <caption className="cc-sr-only">Control lots and their latest run</caption>
              <thead>
                <tr>
                  <th scope="col">Test</th>
                  <th scope="col">Level</th>
                  <th scope="col">Lot</th>
                  <th scope="col">Mean ± SD</th>
                  <th scope="col">Runs</th>
                  <th scope="col">Latest run</th>
                  <th scope="col" />
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <p className="qrow-empty">
                        No control lots yet.{canRecord ? ' Set one up below: the test, the control level, and the mean and SD your laboratory established for the lot.' : ''}
                      </p>
                    </td>
                  </tr>
                )}
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td data-label="Test">
                      <div className="desk-name">{l.test}</div>
                      <div className="desk-meta">{l.testCode}</div>
                    </td>
                    <td data-label="Level">{LEVEL[l.level]}</td>
                    <td data-label="Lot">
                      {l.lotNo}
                      {!l.active ? <span className="muted"> · retired</span> : l.expired ? <span className="muted"> · expired</span> : null}
                    </td>
                    <td data-label="Mean ± SD" className="num">
                      {l.mean} ± {l.sd}
                      {l.unit ? ` ${l.unit}` : ''}
                    </td>
                    <td data-label="Runs" className="num">
                      {l.runs}
                    </td>
                    <td data-label="Latest run">
                      {l.latest ? (
                        <Badge variant={VARIANT[l.latest.verdict]}>
                          {LABEL[l.latest.verdict]}
                          {l.latest.rule ? ` · ${l.latest.rule}` : ''}
                        </Badge>
                      ) : (
                        <span className="muted">not run yet</span>
                      )}
                    </td>
                    <td className="cell-act">
                      <button type="button" className="btn btn-soft btn-sm" aria-pressed={selected === l.id} onClick={() => setSelected(selected === l.id ? null : l.id)}>
                        {selected === l.id ? 'Close' : canRecord && l.active && !l.expired ? 'Record run' : 'View runs'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {current && <LotDetail key={current.id} lot={current} canRecord={canRecord} />}

        {canRecord && (
          <Card>
            <div className="card-h">
              <h3>Set up a control lot</h3>
            </div>
            <p className="lab-note">
              The mean and SD are the ones your laboratory established for this lot on this method. They cannot be changed once a
              run has been judged against them; a new target means a new lot.
            </p>
            <form
              className="lab-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (ready) create.mutate();
              }}
            >
              <label className="field">
                <span>Test</span>
                <select className="input" value={form.testId} onChange={set('testId')}>
                  <option value="">Choose a test…</option>
                  {(tests.data ?? [])
                    .filter((t) => !t.isPanel)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.code})
                      </option>
                    ))}
                </select>
              </label>
              <label className="field">
                <span>Level</span>
                <select className="input" value={form.level} onChange={set('level')}>
                  <option value="1">Low</option>
                  <option value="2">Normal</option>
                  <option value="3">High</option>
                </select>
              </label>
              <label className="field">
                <span>Lot number</span>
                <input className="input" value={form.lotNo} maxLength={60} onChange={set('lotNo')} />
              </label>
              <label className="field">
                <span>Mean</span>
                <input className="input" inputMode="decimal" value={form.mean} onChange={set('mean')} />
              </label>
              <label className="field">
                <span>SD</span>
                <input className="input" inputMode="decimal" value={form.sd} onChange={set('sd')} />
              </label>
              <label className="field">
                <span>Expires (optional)</span>
                <input className="input" type="date" value={form.expiresAt} onChange={set('expiresAt')} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={!ready || create.isPending}>
                Set up lot
              </button>
            </form>
          </Card>
        )}
      </PageState>
    </>
  );

  if (portal === 'org') {
    return (
      <OrgPortal activePage="qc" title="Lab quality control">
        {body}
      </OrgPortal>
    );
  }
  return (
    <LabPortal activePage="qc" title="Quality control" breadcrumb="Quality control">
      {body}
    </LabPortal>
  );
}

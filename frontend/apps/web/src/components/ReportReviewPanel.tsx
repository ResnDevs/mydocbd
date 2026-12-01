import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ScanLine, Trash2 } from 'lucide-react';
import { Badge, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';
import { useAuthedImage } from '../hooks/useAuthedImage';

export interface ExtractedRow {
  id: string;
  analyte: string;
  value: string;
  numeric: number | null;
  unit: string | null;
  refText: string | null;
  abnormal: 'low' | 'high' | null;
  confirmed: boolean;
  originalValue?: string | null;
}

interface ExtractionPayload {
  reportId: string;
  status: 'none' | 'pending' | 'extracted' | 'confirmed' | 'failed';
  model: string | null;
  error: string | null;
  /** The text read off the page, OCR's or the model's. */
  rawText?: string | null;
  reviewedAt: string | null;
  values: ExtractedRow[];
}

export interface ReportReviewPanelProps {
  reportId: string;
  reportType: string;
  labSource?: string | null;
  createdAt: string;
  onClose?: () => void;
}

/**
 * Review what a model read off a lab report, against the report itself.
 *
 * This panel is the product; the extraction is the convenience. Document models
 * are accurate on printed reports but not perfect, and a wrong haemoglobin
 * filed silently into a chart is worse than no value at all. So the original
 * image sits beside the rows, every row starts unticked, and nothing reaches a
 * trend chart until a clinician has confirmed it here.
 *
 * Corrections are edits in place: the model's first reading is kept server-side
 * so the audit trail shows what was changed and by whom.
 */
export function ReportReviewPanel({ reportId, reportType, labSource, createdAt, onClose }: ReportReviewPanelProps) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const imageSrc = useAuthedImage(`/api/v1/reports/${reportId}/file`);
  const [rows, setRows] = useState<ExtractedRow[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['report-extraction', reportId],
    queryFn: () => apiFetch<ExtractionPayload>(`/reports/${reportId}/extraction`),
  });

  useEffect(() => {
    if (data?.values) {
      setRows(data.values);
      setRemoved([]);
    }
  }, [data]);

  const extract = useMutation({
    mutationFn: () => apiFetch<ExtractionPayload>(`/reports/${reportId}/extraction`, { method: 'POST' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['report-extraction', reportId] });
      showToast('Report read — check every value against the image before saving');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not read this report'),
  });

  const save = useMutation({
    mutationFn: () =>
      apiFetch<{ status: string; confirmed: number }>(`/reports/${reportId}/extraction`, {
        method: 'PATCH',
        body: JSON.stringify({
          values: rows.map((r) => ({
            id: r.id,
            analyte: r.analyte,
            value: r.value,
            unit: r.unit ?? undefined,
            confirmed: r.confirmed,
          })),
          deleteIds: removed,
        }),
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['report-extraction', reportId] });
      void qc.invalidateQueries({ queryKey: ['report-values'] });
      showToast(`${res.confirmed} value${res.confirmed === 1 ? '' : 's'} confirmed`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Could not save the review'),
  });

  const patch = (id: string, next: Partial<ExtractedRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...next } : r)));

  const confirmedCount = rows.filter((r) => r.confirmed).length;
  const status = data?.status ?? 'none';
  const allTicked = rows.length > 0 && confirmedCount === rows.length;

  return (
    <div className="rr">
      <div className="rr-head">
        <div className="grow">
          <h3>{reportType}</h3>
          <p className="rr-meta">
            {labSource ? `${labSource} · ` : ''}
            {new Date(createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            {data?.model ? ` · read by ${data.model}` : ''}
          </p>
        </div>
        {status === 'confirmed' && <Badge variant="success">Reviewed</Badge>}
        {status === 'extracted' && <Badge variant="orange">Needs review</Badge>}
        {status === 'failed' && <Badge variant="danger">Failed</Badge>}
        {onClose && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      <div className="rr-body">
        {/* The original stays on screen the whole time — reviewing extracted
            numbers without the source in view is not review. */}
        <div className="rr-image">
          {imageSrc ? (
            <a href={imageSrc} target="_blank" rel="noreferrer">
              <img src={imageSrc} alt={`${reportType} original`} />
            </a>
          ) : (
            <div className="skel rr-image-skel" aria-hidden />
          )}
          <p className="rr-image-cap">Original — click to enlarge</p>
        </div>

        <div className="rr-values">
          {isLoading && <p className="qrow-empty">Loading…</p>}

          {!isLoading && status === 'none' && (
            <div className="rr-empty">
              <p>No values read from this report yet.</p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={extract.isPending}
                onClick={() => extract.mutate()}
              >
                <ScanLine size={15} aria-hidden /> {extract.isPending ? 'Reading…' : 'Read this report'}
              </button>
            </div>
          )}

          {status === 'failed' && (
            <div className="rr-empty">
              <p className="cc-err" role="alert">
                {data?.error ?? 'Could not read this report.'}
              </p>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                disabled={extract.isPending}
                onClick={() => extract.mutate()}
              >
                Try again
              </button>
            </div>
          )}

          {data?.rawText && (
            // The page as it was read: where to look for a result the parser left out.
            <details className="rr-raw" style={{ margin: '4px 0 12px' }}>
              <summary style={{ cursor: 'pointer', fontSize: 13, color: 'var(--color-muted)' }}>Text read from the report</summary>
              <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, lineHeight: 1.45, maxHeight: 260, overflow: 'auto', background: 'var(--color-surface-2, #f6f7fb)', padding: 10, borderRadius: 8, marginTop: 8 }}>
                {data.rawText}
              </pre>
            </details>
          )}

          {rows.length > 0 && (
            <>
              <div className="rr-warn">
                <AlertTriangle size={14} aria-hidden />
                <span>
                  Check each value against the image. Nothing here is saved to the patient’s chart until you
                  confirm it.
                </span>
              </div>

              <div className="cc-table-wrap">
                <table className="cc-table rr-table">
                  <caption className="cc-sr-only">Values read from {reportType}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="rr-tick">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setRows((rs) => rs.map((r) => ({ ...r, confirmed: !allTicked })))}
                        >
                          {allTicked ? 'Untick all' : 'Tick all'}
                        </button>
                      </th>
                      <th scope="col">Test</th>
                      <th scope="col">Value</th>
                      <th scope="col">Unit</th>
                      <th scope="col">Reference</th>
                      <th scope="col" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className={r.confirmed ? 'rr-confirmed' : undefined}>
                        <td className="rr-tick">
                          <label className="cc-sr-only" htmlFor={`ok-${r.id}`}>
                            Confirm {r.analyte}
                          </label>
                          <input
                            id={`ok-${r.id}`}
                            type="checkbox"
                            checked={r.confirmed}
                            onChange={(e) => patch(r.id, { confirmed: e.target.checked })}
                          />
                        </td>
                        <td>
                          <input
                            className="input rr-in"
                            value={r.analyte}
                            aria-label={`Test name for ${r.analyte}`}
                            onChange={(e) => patch(r.id, { analyte: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className={`input rr-in rr-in-value${r.abnormal ? ' abnormal' : ''}`}
                            value={r.value}
                            aria-label={`Value for ${r.analyte}`}
                            onChange={(e) => patch(r.id, { value: e.target.value })}
                          />
                          {r.abnormal && (
                            <span className={`rr-flag ${r.abnormal}`}>
                              {r.abnormal === 'low' ? '▼ low' : '▲ high'}
                            </span>
                          )}
                        </td>
                        <td>
                          <input
                            className="input rr-in rr-in-unit"
                            value={r.unit ?? ''}
                            aria-label={`Unit for ${r.analyte}`}
                            onChange={(e) => patch(r.id, { unit: e.target.value })}
                          />
                        </td>
                        <td className="rr-ref">{r.refText ?? '—'}</td>
                        <td className="cell-act">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`Remove ${r.analyte}`}
                            onClick={() => {
                              setRemoved((d) => [...d, r.id]);
                              setRows((rs) => rs.filter((x) => x.id !== r.id));
                            }}
                          >
                            <Trash2 size={14} aria-hidden />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rr-foot">
                <span className="rr-count">
                  {confirmedCount} of {rows.length} confirmed
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={extract.isPending}
                  onClick={() => extract.mutate()}
                >
                  <ScanLine size={14} aria-hidden /> Read again
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={save.isPending || confirmedCount === 0}
                  onClick={() => save.mutate()}
                >
                  <Check size={15} aria-hidden /> Save {confirmedCount} to chart
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

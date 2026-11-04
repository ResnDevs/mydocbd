import { useQuery } from '@tanstack/react-query';
import { ScanLine } from 'lucide-react';
import { Card, PageHeader } from '@connected-care/ui';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';
import { StudyFiles, type StudyFile } from '../../components/StudyFiles';

interface StudyReport {
  id: string; modality: string; studyName: string; bodyPart: string | null;
  findings: string | null; impression: string | null;
  signedAt: string | null; signedByName: string | null;
  images: StudyFile[];
}

/**
 * The patient's own scan and X-ray reports.
 *
 * Reads /me/imaging, which resolves the caller's own record on the server and
 * returns only reports a radiologist has signed: a draft never reaches the
 * patient, and there is no patient id in the URL to change.
 */
export function MyImagingRoute() {
  const { data, isLoading, error, refetch } = useQuery<{ studies: StudyReport[] }>({
    queryKey: ['my-imaging'],
    queryFn: () => apiFetch('/me/imaging'),
  });

  return (
    <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
      {data && (
        <>
          <PageHeader title="Scans & X-rays" subtitle="Your imaging reports, once the radiologist has signed them." />
          {data.studies.length === 0 ? (
            <Card>
              <div className="card-h"><h3>No reports yet</h3></div>
              <p className="qrow-empty">
                When a scan or X-ray you have had is reported and signed, the report will show here.
              </p>
            </Card>
          ) : (
            data.studies.map((s) => (
              <Card key={s.id}>
                <div className="card-h">
                  <h3>{s.studyName}{s.bodyPart ? ` · ${s.bodyPart}` : ''}</h3>
                  <span className="muted">{s.modality.toUpperCase()}</span>
                </div>
                <div style={{ padding: 20, display: 'grid', gap: 10 }}>
                  {s.impression && <div><b>Impression</b><br /><span style={{ whiteSpace: 'pre-wrap' }}>{s.impression}</span></div>}
                  {s.findings && <div><b>Findings</b><br /><span style={{ whiteSpace: 'pre-wrap' }}>{s.findings}</span></div>}
                  <StudyFiles files={s.images ?? []} path={`/me/imaging/${s.id}/images/`} />
                  {s.signedAt && (
                    <div className="muted">Signed {new Date(s.signedAt).toLocaleString()}{s.signedByName ? ` by ${s.signedByName}` : ''}</div>
                  )}
                </div>
              </Card>
            ))
          )}
          <div className="rr-warn">
            <ScanLine size={14} aria-hidden />
            <span>
              A report is for your doctor to explain. Bring questions about it to your next visit.
            </span>
          </div>
        </>
      )}
    </PageState>
  );
}

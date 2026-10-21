import { useQuery } from '@tanstack/react-query';
import { BedDouble } from 'lucide-react';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

interface Stay {
  id: string; ward: string; wardKind: string; bed: string;
  doctor: string | null; reason: string | null;
  admittedAt: string; days: number;
  attendantName: string | null; attendantPhone: string | null;
}

/**
 * The patient's own stay.
 *
 * Reads /me/admission, which resolves the caller's own record on the server and
 * returns at most one admission. There is no id in the URL to change, and the
 * ward and bed lists the staff portals use are refused outright for this role.
 */
export function MyAdmissionRoute() {
  const { data, isLoading, error, refetch } = useQuery<{ admitted: boolean; admission: Stay | null }>({
    queryKey: ['my-admission'],
    queryFn: () => apiFetch('/me/admission'),
  });

  return (
    <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
      {data && (
        <>
          <PageHeader title="My bed" subtitle="Where you are staying in hospital." />
          {!data.admitted || !data.admission ? (
            <Card>
              <div className="card-h"><h3>You are not admitted</h3></div>
              <p className="qrow-empty">
                If you are staying in hospital, your ward and bed will show here.
              </p>
            </Card>
          ) : (
            <>
              <Card>
                <div className="card-h">
                  <h3>Your bed</h3>
                  <Badge variant="blue">Admitted</Badge>
                </div>
                <div style={{ padding: 20 }}>
                  <div style={{ fontSize: 28, fontWeight: 700, color: 'var(--color-primary)' }}>
                    {data.admission.ward} · {data.admission.bed}
                  </div>
                  <p className="muted" style={{ margin: '4px 0 0' }}>
                    {data.admission.wardKind?.toUpperCase()}
                  </p>
                  <p style={{ margin: '10px 0 0' }}>Day {data.admission.days} of your stay</p>
                </div>
              </Card>

              <Card>
                <div className="card-h"><h3>Details</h3></div>
                <div style={{ padding: 20, display: 'grid', gap: 10 }}>
                  {data.admission.doctor && <div><b>Under the care of</b><br />{data.admission.doctor}</div>}
                  {data.admission.reason && <div><b>Reason for admission</b><br />{data.admission.reason}</div>}
                  <div><b>Admitted</b><br />{new Date(data.admission.admittedAt).toLocaleString()}</div>
                  {data.admission.attendantName && (
                    <div><b>Attendant</b><br />{data.admission.attendantName}{data.admission.attendantPhone ? ` · ${data.admission.attendantPhone}` : ''}</div>
                  )}
                </div>
              </Card>

              <div className="rr-warn">
                <BedDouble size={14} aria-hidden />
                <span>
                  Ask the nurse or the desk if anything here looks wrong — this is what the
                  hospital&rsquo;s own records say.
                </span>
              </div>
            </>
          )}
        </>
      )}
    </PageState>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { BackendPortal } from '../../layouts/BackendPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type Detail = {
  org: {
    id: string;
    name: string;
    slug: string;
    kind: string;
    supportPhone?: string | null;
    seatLimit: number;
    pricePerSeatBdt: number;
    counts: { patients: number; chambers: number; doctors: number; activeDoctors: number; assistants: number };
    subscription: { planId: string; plan: string; status: string; renewsAt: string | null; note: string | null } | null;
  };
  doctors: Array<{
    userId: string;
    doctorId: string | null;
    name: string;
    phone: string;
    email?: string | null;
    active: boolean;
    spec: string;
    bmdc: string | null;
    chambers: Array<{ id: string; name: string }>;
    subscription: { status: string; plan: string | null } | null;
    assistants: Array<{ id: string; name: string; phone: string; active: boolean; status: string }>;
  }>;
  assistants: Array<{ userId: string; name: string; phone: string; active: boolean; doctors: string[] }>;
};

const ACTIVE_STATES = ['active', 'trialing'];

export default function OrganizationDetailPage() {
  const { id = '' } = useParams();
  const { showToast } = useToast();
  const qc = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['platform-org', id],
    queryFn: () => apiFetch<Detail>(`/platform/organizations/${id}`),
    enabled: !!id,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['platform-org', id] });

  const toggleUser = useMutation({
    mutationFn: (u: { userId: string; active: boolean }) =>
      apiFetch(`/platform/users/${u.userId}`, { method: 'PATCH', body: JSON.stringify({ active: u.active }) }),
    onSuccess: () => {
      invalidate();
      showToast('Updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const setDoctorSub = useMutation({
    mutationFn: (p: { doctorId: string; status: string }) =>
      apiFetch(`/platform/doctors/${p.doctorId}/subscription`, { method: 'PATCH', body: JSON.stringify({ status: p.status }) }),
    onSuccess: () => {
      invalidate();
      showToast('Subscription updated');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  return (
    <BackendPortal activePage="organizations" title="Organization">
      <PageHeader
        title={data?.org.name ?? 'Organization'}
        subtitle={data ? `${data.org.kind} · ${data.org.slug}` : ''}
      />
      <div style={{ marginBottom: 14 }}>
        <Link to="/backend/organizations" className="btn btn-ghost btn-sm">← All organizations</Link>
      </div>
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px,1fr))', gap: 12, marginBottom: 18 }}>
              <Card className="kpi"><div className="val">{data.org.counts.activeDoctors}<span style={{ fontSize: 13, color: 'var(--color-muted)' }}>/{data.org.counts.doctors}</span></div><div className="lbl">Active doctors</div></Card>
              <Card className="kpi"><div className="val">{data.org.counts.assistants}</div><div className="lbl">Assistants</div></Card>
              <Card className="kpi"><div className="val">{data.org.counts.patients}</div><div className="lbl">Patients</div></Card>
              <Card className="kpi"><div className="val">{data.org.counts.chambers}</div><div className="lbl">Chambers</div></Card>
              <Card className="kpi">
                <div className="val">৳{(data.org.pricePerSeatBdt * data.org.counts.activeDoctors).toLocaleString()}</div>
                <div className="lbl">Monthly ({data.org.counts.activeDoctors} × ৳{data.org.pricePerSeatBdt}/seat)</div>
              </Card>
            </div>

            <div style={{ marginBottom: 18 }}>
            <Card>
              <div className="card-h">
                <h3>Subscription</h3>
                {data.org.subscription && (
                  <Badge variant={ACTIVE_STATES.includes(data.org.subscription.status) ? 'success' : 'orange'}>
                    {data.org.subscription.status}
                  </Badge>
                )}
              </div>
              <div style={{ padding: '12px 20px', fontSize: 13.5, color: 'var(--color-muted)' }}>
                {data.org.subscription
                  ? `${data.org.subscription.plan} · seat limit ${data.org.seatLimit}${data.org.subscription.note ? ` · ${data.org.subscription.note}` : ''}`
                  : 'No subscription'}{' '}
                — manage plan/status from <Link to="/backend/organizations">Organizations</Link>.
              </div>
            </Card>
            </div>

            <div style={{ marginBottom: 18 }}>
            <Card>
              <div className="card-h"><h3>Doctors</h3><Badge>{data.doctors.length}</Badge></div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 820 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <th style={{ padding: '12px 20px', textAlign: 'left' }}>Doctor</th>
                      <th>Phone</th>
                      <th>Chambers</th>
                      <th>Assistants</th>
                      <th>Can prescribe</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.doctors.map((d) => {
                      const subActive = !d.subscription || ACTIVE_STATES.includes(d.subscription.status);
                      return (
                        <tr key={d.userId} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td style={{ padding: '12px 20px' }}>
                            <div style={{ fontWeight: 600 }}>{d.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{d.spec}{d.bmdc ? ` · BMDC ${d.bmdc}` : ''}</div>
                          </td>
                          <td className="tnum">{d.phone}</td>
                          <td>{d.chambers.map((c) => c.name).join(', ') || '—'}</td>
                          <td>{d.assistants.length === 0 ? '—' : d.assistants.map((a) => a.name).join(', ')}</td>
                          <td>
                            <Badge variant={subActive ? 'success' : 'orange'}>{d.subscription?.status ?? 'trialing'}</Badge>
                          </td>
                          <td>
                            <Badge variant={d.active ? 'success' : 'orange'}>{d.active ? 'Active' : 'Inactive'}</Badge>
                          </td>
                          <td style={{ padding: '12px 20px', whiteSpace: 'nowrap' }}>
                            {d.doctorId && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={setDoctorSub.isPending}
                                onClick={() => setDoctorSub.mutate({ doctorId: d.doctorId!, status: subActive ? 'cancelled' : 'active' })}
                              >
                                {subActive ? 'Suspend sub' : 'Activate sub'}
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={toggleUser.isPending}
                              onClick={() => toggleUser.mutate({ userId: d.userId, active: !d.active })}
                            >
                              {d.active ? 'Disable' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
            </div>

            <Card>
              <div className="card-h"><h3>Assistants</h3><Badge>{data.assistants.length}</Badge></div>
              {data.assistants.length === 0 ? (
                <p className="muted" style={{ padding: 20 }}>No assistants — they belong to this clinic&apos;s doctors.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5, minWidth: 600 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <th style={{ padding: '12px 20px', textAlign: 'left' }}>Assistant</th>
                        <th>Phone</th>
                        <th>Works for</th>
                        <th>Status</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.assistants.map((a) => (
                        <tr key={a.userId} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td style={{ padding: '12px 20px', fontWeight: 600 }}>{a.name}</td>
                          <td className="tnum">{a.phone}</td>
                          <td>{a.doctors.join(', ') || '—'}</td>
                          <td><Badge variant={a.active ? 'success' : 'orange'}>{a.active ? 'Active' : 'Inactive'}</Badge></td>
                          <td style={{ padding: '12px 20px', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={toggleUser.isPending}
                              onClick={() => toggleUser.mutate({ userId: a.userId, active: !a.active })}
                            >
                              {a.active ? 'Disable' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </PageState>
    </BackendPortal>
  );
}

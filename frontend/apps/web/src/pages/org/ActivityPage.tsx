import { useQuery } from '@tanstack/react-query';
import { Badge, Card, KpiTile, PageHeader } from '@connected-care/ui';
import { Activity, Calendar, ClipboardList, Users } from 'lucide-react';
import { OrgPortal } from '../../layouts/OrgPortal';
import { PageState } from '../../components/PageState';
import { apiFetch } from '../../lib/api';

type ActivityPayload = {
  todayAppts: number;
  pendingRequests: number;
  waitlist: number;
  rxThisMonth: number;
  completedToday: number;
  cancelledToday: number;
  doctors: Array<{
    id: string;
    name: string;
    spec: string;
    active: boolean;
    chamber: string;
    visits: number;
    prescriptionsThisMonth: number;
  }>;
};

export default function OrgActivityPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['org-activity'],
    queryFn: () => apiFetch<ActivityPayload>('/org/activity'),
  });

  return (
    <OrgPortal activePage="activity" title="Clinic activity">
      <PageHeader title="Clinic activity" subtitle="Live volume across your organization" />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data && (
          <>
            <div className="grid-4" style={{ marginBottom: 16 }}>
              <KpiTile value={data.todayAppts} label="Appts today" icon={<Calendar size={20} />} iconBg="rgba(140,185,243,.16)" iconColor="#8CB9F3" />
              <KpiTile value={data.completedToday} label="Completed today" icon={<Activity size={20} />} iconBg="rgba(166,204,193,.18)" iconColor="#A6CCC1" />
              <KpiTile value={data.waitlist} label="Waitlist" icon={<Users size={20} />} iconBg="rgba(237,215,104,.18)" iconColor="#EDD768" />
              <KpiTile value={data.rxThisMonth} label="Rx this month" icon={<ClipboardList size={20} />} iconBg="rgba(230,195,204,.2)" iconColor="#E6C3CC" />
            </div>
            <div className="grid-2" style={{ marginBottom: 16 }}>
              <Card>
                <div className="card-h"><h3>Pending requests</h3><Badge variant="orange">{data.pendingRequests}</Badge></div>
                <p className="muted" style={{ padding: '0 20px 18px', margin: 0, fontSize: 13.5 }}>
                  Includes standard requests and waitlist entries waiting for an opening.
                </p>
              </Card>
              <Card>
                <div className="card-h"><h3>Cancellations today</h3><Badge>{data.cancelledToday}</Badge></div>
                <p className="muted" style={{ padding: '0 20px 18px', margin: 0, fontSize: 13.5 }}>
                  When a visit is cancelled, waitlisted patients are notified automatically.
                </p>
              </Card>
            </div>
            <Card>
              <div className="card-h">
                <h3>Doctor productivity</h3>
                <Badge>{data.doctors.length}</Badge>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Doctor</th>
                      <th>Chamber</th>
                      <th>Visits (all time)</th>
                      <th>Rx this month</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.doctors.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{d.name}</div>
                          <div className="muted" style={{ fontSize: 12 }}>{d.spec}</div>
                        </td>
                        <td>{d.chamber}</td>
                        <td>{d.visits}</td>
                        <td>{d.prescriptionsThisMonth}</td>
                        <td>
                          <Badge variant={d.active ? 'success' : 'orange'}>{d.active ? 'active' : 'off'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </PageState>
    </OrgPortal>
  );
}

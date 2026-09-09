import { Link } from 'react-router-dom';
import { Badge, Card, KpiTile } from '@connected-care/ui';
import { UserPlus, ListOrdered, Calendar, Upload } from 'lucide-react';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { DoctorContextSwitch } from '../../components/DoctorContextSwitch';
import { PageState } from '../../components/PageState';
import { useAssistantSession } from '../../context/AssistantSessionContext';
import { useAssistantDashboard, useSessionUser } from '../../hooks/clinical';

const icons = [UserPlus, ListOrdered, Calendar, Upload];

function DashboardContent() {
  const user = useSessionUser();
  const { activeDoctorName, activeChamberName, links, context, isLoading: sessionLoading } = useAssistantSession();
  const { data, isLoading, error, refetch } = useAssistantDashboard();
  const pageLoading = isLoading || sessionLoading;

  const firstName = (user?.name ?? 'Assistant').split(' ')[0];
  const dateStr = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const subtitle = `${dateStr} · Reception desk for ${activeDoctorName} · ${activeChamberName}`;

  return (
    <PageState loading={pageLoading} error={error} onRetry={() => refetch()}>
      {!data ? (
        <p className="muted desk-empty-lg">
          Dashboard data unavailable. Check API is running (`npm run dev`) and try again.
        </p>
      ) : (
        <>
          <div className="greet">
            <div>
              <h1>Good morning, {firstName}</h1>
              <p>{subtitle}</p>
            </div>
            <div className="quick">
              <DoctorContextSwitch />
              <Link to="/desk/queue" className="btn btn-ghost">
                Manage queue
              </Link>
              <Link to="/desk/appointments" className="btn btn-ghost">
                Appointments
              </Link>
              <Link to="/desk/messages" className="btn btn-ghost">
                Messages
              </Link>
              <Link to="/desk/settings" className="btn btn-ghost">
                Blood donor
              </Link>
              <Link to="/desk/register" className="btn btn-primary">
                Register patient
              </Link>
            </div>
          </div>

          <div className="kpis">
            {data.kpis.map((k, i) => {
              const Icon = icons[i] ?? UserPlus;
              return (
                <KpiTile
                  key={k.label}
                  value={k.value}
                  label={k.label}
                  trend={k.trend}
                  trendUp={k.trendUp}
                  icon={<Icon size={20} />}
                  iconBg={k.iconBg}
                  iconColor={k.iconColor}
                />
              );
            })}
          </div>

          {links.length > 1 && (
            <div className="desk-current">
              <Card>
                <div className="card-h">
                  <h3>Your assigned doctors</h3>
                  <span className="sub">{links.length} active</span>
                </div>
                <div className="assigned-docs desk-doc-list">
                  {links.map((l) => (
                    <div
                      key={l.doctor.id}
                      className={`assigned-doc-row${context?.doctorId === l.doctor.id ? ' active' : ''}`}
                    >
                      <div className="avatar-init desk-doc-av" style={{ background: l.doctor.grad }}>
                        {l.doctor.init}
                      </div>
                      <div className="grow">
                        <div className="desk-name">{l.doctor.name}</div>
                        <div className="desk-doc-sub">
                          {l.doctor.spec} · {l.chambers.map((c) => c.name).join(', ')}
                        </div>
                      </div>
                      <div className="chip-row">
                        {l.link.perms.slice(0, 3).map((p) => (
                          <span key={p} className="miniptag">
                            {p}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}

          <div className="grid2">
            <Card>
              <div className="card-h">
                <h3>Quick actions</h3>
              </div>
              <div className="qrow">
                <div className="grow">
                  <div className="nm">Register walk-in patient</div>
                  <div className="meta">Search or create a record, then check in</div>
                </div>
                <Link to="/desk/register" className="btn btn-primary btn-sm">
                  Open
                </Link>
              </div>
              <div className="qrow">
                <div className="grow">
                  <div className="nm">Manage live queue</div>
                  <div className="meta">View waiting patients and tokens</div>
                </div>
                <Link to="/desk/queue" className="btn btn-ghost btn-sm">
                  Queue
                </Link>
              </div>
            </Card>
            <Card>
              <div className="card-h">
                <h3>Today&apos;s schedule</h3>
                <span className="sub push-right">
                  {activeDoctorName.replace(/^Dr\.\s*/, '')}
                </span>
              </div>
              {data.schedule.length === 0 ? (
                <p className="muted desk-empty">
                  No appointments scheduled for today
                </p>
              ) : (
                data.schedule.map((s) => (
                  <div key={s.time + s.name} className="qrow">
                    <div className="time desk-appt-time">
                      {s.time}
                    </div>
                    <div className="grow">
                      <div className="nm">{s.name}</div>
                      <div className="meta">{s.meta}</div>
                    </div>
                    <Badge variant={s.status === 'arrived' ? 'blue' : s.status === 'confirmed' ? 'success' : 'yellow'}>
                      {s.status}
                    </Badge>
                  </div>
                ))
              )}
            </Card>
          </div>
        </>
      )}
    </PageState>
  );
}

export default function DashboardPage() {
  return (
    <AssistantPortal
      activePage="dashboard"
      title="Dashboard"
      primaryAction={{ label: 'Register patient', href: '/desk/register' }}
    >
      <DashboardContent />
    </AssistantPortal>
  );
}

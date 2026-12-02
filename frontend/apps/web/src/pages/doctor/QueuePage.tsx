import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT, usePortalLocale } from '../../context/PortalI18nContext';
import { useChamberId, useQueueActions, useQueueState } from '../../hooks/clinical';
import { apiFetch } from '../../lib/api';
import { printQueueTicket } from '../../lib/queue-ticket';
import { getSession } from '../../lib/session';

type DailyRegister = {
  date: string;
  total: number;
  waiting: number;
  inProgress: number;
  completed: number;
  skipped: number;
  entries: Array<{
    id: string;
    serial: number;
    token: string;
    patientId: string;
    name: string;
    phone: string;
    meta: string;
    initialDiagnosis: string | null;
    status: 'waiting' | 'in-progress' | 'completed' | 'skipped';
    checkedInAt: string;
  }>;
};

const todayYmd = () => new Date().toLocaleDateString('en-CA');

export default function QueuePage() {
  const t = usePortalT();
  const isBn = usePortalLocale() === 'bn';
  const { chamberId, chamberName } = useChamberId();
  const { data, isLoading, error, refetch } = useQueueState();
  const { callNext, complete, skip } = useQueueActions();
  const doctorName = getSession()?.user?.name;
  const [registerDate, setRegisterDate] = useState(todayYmd);
  const daily = useQuery({
    queryKey: ['queue-daily', chamberId, registerDate],
    queryFn: () => apiFetch<DailyRegister>(`/queue/daily?chamberId=${encodeURIComponent(chamberId!)}&date=${encodeURIComponent(registerDate)}`),
    enabled: Boolean(chamberId),
  });

  const current = data?.current;
  const waiting = data?.waiting ?? [];
  const currentPatientId = (current as { patientId?: string } | null)?.patientId;

  return (
    <DoctorPortal activePage="queue" title="Queue" breadcrumb="Queue">
      <PageHeader
        title={t('queue.title', 'Live queue')}
        subtitle={`${waiting.length} ${t('common.waitingCount', 'waiting')}${chamberName ? ` · ${chamberName}` : ''}`}
        actions={
          <>
            <Link to="/app/prescribe/new" className={`btn btn-soft${isBn ? ' bn' : ''}`}>
              {t('prescription.walkInRx', 'Walk-in prescribe')}
            </Link>
            <button type="button" className={`btn btn-ghost${isBn ? ' bn' : ''}`} onClick={() => skip.mutate()} disabled={!current || skip.isPending}>
              {t('queue.skip', 'Skip current')}
            </button>
            <button type="button" className={`btn btn-primary${isBn ? ' bn' : ''}`} onClick={() => callNext.mutate()} disabled={waiting.length === 0 || callNext.isPending}>
              {t('queue.callNext', 'Call next patient')}
            </button>
          </>
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {current && (
          <div className="card" style={{ marginBottom: 18, borderLeft: '4px solid var(--color-primary)' }}>
            <div className="card-h">
              <h3>{t('queue.nowConsulting', 'Now consulting')}</h3>
              <Badge variant="blue">{t('common.inProgress', 'In progress')}</Badge>
            </div>
            <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div className="token" style={{ width: 52, height: 52, borderRadius: 12, background: 'var(--color-primary)', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 18 }}>
                {current.token}
              </div>
              <div style={{ flex: 1, minWidth: 160 }}>
                <div style={{ fontWeight: 700, fontSize: 17 }}>{current.name}</div>
                <div style={{ color: 'var(--color-muted)', fontSize: 13 }}>{current.meta}</div>
                {current.initialDiagnosis && (
                  <div style={{ fontSize: 12.5, color: 'var(--color-primary)', marginTop: 4, fontWeight: 600 }}>
                    {t('common.initialDx', 'Initial diagnosis')}: {current.initialDiagnosis}
                  </div>
                )}
              </div>
              {currentPatientId && (
                <>
                  <Link to={`/app/patients/${currentPatientId}`} className="btn btn-ghost btn-sm">{t('common.history', 'History')}</Link>
                  <Link to={`/app/prescribe/${currentPatientId}`} className="btn btn-primary btn-sm">{t('common.prescribe', 'Prescribe')}</Link>
                </>
              )}
              <button type="button" className="btn btn-soft btn-sm" onClick={() => complete.mutate()} disabled={complete.isPending}>
                {t('queue.completeVisit', 'Complete visit')}
              </button>
            </div>
          </div>
        )}
        <Card>
          <div className="card-h">
            <h3>{t('queue.waiting', 'Waiting')}</h3>
            <Badge variant="yellow">{waiting.length}</Badge>
          </div>
          {waiting.length === 0 ? (
            <p className="text-muted" style={{ padding: 20 }}>{t('queue.queueEmpty', 'Queue is empty.')}</p>
          ) : (
            waiting.map((e) => {
              const pid = (e as { patientId?: string }).patientId;
              return (
                <div key={e.id} className="qrow">
                  <div className="token">{e.token}</div>
                  <div style={{ flex: 1 }}>
                    <div className="nm">{e.name}</div>
                    <div className="meta">{e.meta}</div>
                    {e.initialDiagnosis && (
                      <div style={{ fontSize: 12.5, color: 'var(--color-primary)', marginTop: 4, fontWeight: 600 }}>
                        {t('common.initialDx', 'Initial diagnosis')}: {e.initialDiagnosis}
                      </div>
                    )}
                  </div>
                  {pid && <Link to={`/app/patients/${pid}`} className="btn btn-ghost btn-sm">{t('common.open', 'Open')}</Link>}
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() =>
                      printQueueTicket({
                        token: e.token,
                        patientName: e.name,
                        chamberName,
                        doctorName,
                        meta: e.meta,
                      })
                    }
                  >
                    Print ticket
                  </button>
                </div>
              );
            })
          )}
        </Card>
        {chamberId && (
          <Card style={{ marginTop: 18 }}>
            <div className="card-h" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div>
                <h3>{t('queue.dailyRegister', 'Daily patient register')}</h3>
                {daily.data && (
                  <span className="muted" style={{ fontSize: 12 }}>
                    {daily.data.total} total · {daily.data.completed} completed · {daily.data.waiting} waiting · {daily.data.skipped} skipped
                  </span>
                )}
              </div>
              <input
                type="date"
                className="input"
                aria-label="Register date"
                style={{ width: 160 }}
                value={registerDate}
                onChange={(e) => setRegisterDate(e.target.value)}
              />
            </div>
            {daily.isLoading ? (
              <p className="text-muted" style={{ padding: 20 }}>Loading…</p>
            ) : !daily.data?.entries.length ? (
              <p className="text-muted" style={{ padding: 20 }}>No patients checked in on {registerDate}.</p>
            ) : (
              <div className="cc-table-wrap">
                <table className="cc-table">
                  <thead>
                    <tr>
                      <th>Serial</th>
                      <th>Patient</th>
                      <th>Check-in</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {daily.data.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td><strong>#{entry.serial}</strong> <span className="muted">({entry.token})</span></td>
                        <td>
                          <strong>{entry.name}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {entry.phone} · {entry.meta}
                            {entry.initialDiagnosis ? ` · Dx: ${entry.initialDiagnosis}` : ''}
                          </div>
                        </td>
                        <td className="muted">{new Date(entry.checkedInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                        <td>
                          <Badge variant={entry.status === 'completed' ? 'success' : entry.status === 'in-progress' ? 'blue' : entry.status === 'waiting' ? 'yellow' : 'muted'}>
                            {entry.status}
                          </Badge>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                          <Link to={`/app/patients/${entry.patientId}`} className="btn btn-ghost btn-sm">History</Link>
                          <Link to={`/app/prescribe/${entry.patientId}`} className="btn btn-soft btn-sm" style={{ marginLeft: 4 }}>Prescribe</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </PageState>
    </DoctorPortal>
  );
}

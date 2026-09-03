import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { useFollowUps } from '../../hooks/clinical';

export default function FollowUpsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const { data = [], isLoading, error, refetch, remind } = useFollowUps();

  const sendReminder = async (patientId: string, name: string) => {
    try {
      await remind.mutateAsync(patientId);
      showToast(`Reminder sent to ${name}`);
    } catch {
      showToast('Could not send reminder');
    }
  };

  const sendAll = async () => {
    if (!data.length || !window.confirm(`Send SMS reminders to ${data.length} patients?`)) return;
    let ok = 0;
    for (const p of data) {
      try {
        await remind.mutateAsync(p.id);
        ok += 1;
      } catch {
        /* continue */
      }
    }
    showToast(`Reminders sent: ${ok}/${data.length}`);
  };

  return (
    <DoctorPortal activePage="followup" title="Follow-up Center">
      <PageHeader
        title={t('followups.title', 'Follow-up Center')}
        subtitle={t('followups.subtitle', 'SMS reminders · patient recall')}
        actions={
          data.length > 0 ? (
            <button type="button" className="btn btn-soft btn-sm" disabled={remind.isPending} onClick={() => void sendAll()}>
              Remind all ({data.length})
            </button>
          ) : undefined
        }
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {data.length === 0 ? (
          <Card>
            <div style={{ padding: '48px 24px', textAlign: 'center' }}>
              <h3 style={{ marginBottom: 8 }}>No overdue follow-ups</h3>
              <p className="muted" style={{ marginBottom: 0 }}>
                Patients due for a return visit (30+ days since last prescription) will appear here.
              </p>
            </div>
          </Card>
        ) : (
          <Card>
            <div className="card-h">
              <h3>Overdue follow-ups</h3>
              <Badge variant="orange">{data.length}</Badge>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                  <th style={{ padding: '12px 20px' }}>Patient</th>
                  <th>Last visit</th>
                  <th>Diagnosis</th>
                  <th>Overdue</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '12px 20px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="avatar-init" style={{ width: 32, height: 32, fontSize: 12 }}>
                          {p.init}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          <div className="muted tnum" style={{ fontSize: 12 }}>{p.phone}</div>
                        </div>
                      </div>
                    </td>
                    <td className="muted">
                      {p.lastVisit ? new Date(p.lastVisit).toLocaleDateString('en-GB') : '—'}
                    </td>
                    <td>{p.lastDiagnosis}</td>
                    <td>
                      <Badge variant="orange">{p.daysOverdue}d</Badge>
                    </td>
                    <td style={{ padding: '12px 20px' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={remind.isPending}
                        onClick={() => void sendReminder(p.id, p.name)}
                      >
                        Send SMS
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </PageState>
    </DoctorPortal>
  );
}

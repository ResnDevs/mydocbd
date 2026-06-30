import { useEffect, useState } from 'react';
import { Card, PageHeader, useToast } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { PageState } from '../../components/PageState';
import { usePortalT } from '../../context/PortalI18nContext';
import { TwoFactorCard } from '../../components/TwoFactorCard';
import { AccountSecurityCard } from '../../components/AccountSecurityCard';
import { useDoctorSettings } from '../../hooks/clinical';

export default function SettingsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const { data, isLoading, error, refetch, update } = useDoctorSettings();
  const [soloPractice, setSoloPractice] = useState(false);
  const [queueSound, setQueueSound] = useState(true);
  const [newReports, setNewReports] = useState(true);
  const [followUpReminders, setFollowUpReminders] = useState(true);
  useEffect(() => {
    if (data) {
      setSoloPractice(data.worksWithoutAssistant);
      if (data.notifications) {
        setQueueSound(data.notifications.queueSound);
        setNewReports(data.notifications.newReports);
        setFollowUpReminders(data.notifications.followUpReminders);
      }
    }
  }, [data]);

  const saveWorkflow = async () => {
    try {
      await update.mutateAsync({ worksWithoutAssistant: soloPractice });
      showToast('Practice settings saved');
    } catch {
      showToast('Could not save settings');
    }
  };

  const saveNotifications = async () => {
    try {
      await update.mutateAsync({
        worksWithoutAssistant: soloPractice,
        notifications: { queueSound, newReports, followUpReminders },
      });
      showToast('Notification preferences saved');
    } catch {
      showToast('Could not save notifications');
    }
  };

  return (
    <DoctorPortal activePage="settings" title="Settings">
      <PageHeader title={t('settings.title', 'Settings')} subtitle={t('settings.subtitle', 'Clinic workflow and notifications')} />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <div className="card" style={{ maxWidth: 640, marginBottom: 18 }}>
          <div className="card-h">
            <h3>{t('settings.workflow', 'Practice workflow')}</h3>
          </div>
          <div style={{ padding: 20 }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={soloPractice}
                onChange={(e) => setSoloPractice(e.target.checked)}
                style={{ marginTop: 4 }}
              />
              <span>
                <strong>{t('settings.soloPractice', 'I work without an assistant')}</strong>
                <br />
                <span className="muted" style={{ fontSize: 13 }}>
                  {t('settings.soloPracticeDesc', 'You manage your own queue, check-ins, and appointments from the doctor portal. No assistant invite is required.')}
                </span>
              </span>
            </label>
            {data?.hasActiveAssistants && soloPractice && (
              <p className="muted" style={{ fontSize: 13, margin: '0 0 12px' }}>
                You still have active assistants — they can help, but the system treats you as solo-capable.
              </p>
            )}
            <button type="button" className="btn btn-primary" disabled={update.isPending} onClick={() => void saveWorkflow()}>
              {t('settings.saveWorkflow', 'Save workflow')}
            </button>
          </div>
        </div>
        <div style={{ maxWidth: 640 }}>
          <Card>
            <div className="card-h">
              <h3>{t('settings.notificationsTitle', 'Notifications')}</h3>
            </div>
            <div style={{ padding: 20 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <input type="checkbox" checked={queueSound} onChange={(e) => setQueueSound(e.target.checked)} />
                {t('settings.queueSoundAlerts', 'Queue sound alerts')}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <input type="checkbox" checked={newReports} onChange={(e) => setNewReports(e.target.checked)} />
                {t('settings.newReportNotifications', 'New report notifications')}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <input type="checkbox" checked={followUpReminders} onChange={(e) => setFollowUpReminders(e.target.checked)} />
                {t('settings.followUpReminders', 'Follow-up reminders')}
              </label>
              <button type="button" className="btn btn-primary" disabled={update.isPending} onClick={() => void saveNotifications()}>
                {t('settings.saveNotifications', 'Save notifications')}
              </button>
            </div>
          </Card>
        </div>
        <div style={{ maxWidth: 640, marginTop: 18 }}>
          <AccountSecurityCard />
          <div style={{ marginTop: 18 }}>
            <TwoFactorCard />
          </div>
        </div>
      </PageState>
    </DoctorPortal>
  );
}

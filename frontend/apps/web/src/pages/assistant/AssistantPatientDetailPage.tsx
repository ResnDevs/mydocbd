import { Link, useParams } from 'react-router-dom';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { PageState } from '../../components/PageState';
import { useAssistantSession } from '../../context/AssistantSessionContext';
import { usePortalT } from '../../context/PortalI18nContext';
import { usePatient, useQueueActions } from '../../hooks/clinical';

export default function AssistantPatientDetailPage() {
  const { id = '' } = useParams();
  const t = usePortalT();
  const { showToast } = useToast();
  const { context } = useAssistantSession();
  const { data: patient, isLoading, error, refetch } = usePatient(id);
  const { checkIn } = useQueueActions(context?.chamberId);

  const handleCheckIn = () => {
    if (!patient) return;
    checkIn.mutate({ patientId: patient.id }, {
      onSuccess: (result) => {
        showToast(`${patient.name} checked in — token ${(result as { token?: string })?.token ?? 'assigned'}`);
      },
      onError: () => showToast(`Could not check in ${patient.name}`),
    });
  };

  return (
    <AssistantPortal activePage="patients" title={patient?.name ?? 'Patient'}>
      <p style={{ margin: '0 0 12px', fontSize: 13 }}>
        <Link to="/desk/patients">{t('patients.title', 'Patients')}</Link>
        <span className="muted"> › {patient?.name ?? id}</span>
      </p>
      <PageHeader
        title={patient?.name ?? 'Patient'}
        subtitle={t('patients.assistantDetailSub', 'Demographics only — no clinical history')}
      />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        {patient && (
          <Card>
            <div className="qrow" style={{ padding: 20 }}>
              <div className="avatar-init" style={{ width: 56, height: 56, background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                {patient.init}
              </div>
              <div style={{ flex: 1 }}>
                <div className="nm">{patient.name}</div>
                <div className="meta">
                  {patient.phone} · {patient.age}y · {patient.blood} · {patient.sex}
                </div>
              </div>
              <Badge variant="blue">{patient.id}</Badge>
            </div>
            <div style={{ padding: '0 20px 20px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={checkIn.isPending} onClick={handleCheckIn}>
                {t('common.checkIn', 'Check in')}
              </button>
              <Link to="/desk/register" className="btn btn-soft btn-sm">
                {t('common.register', 'Register visit')}
              </Link>
            </div>
          </Card>
        )}
      </PageState>
    </AssistantPortal>
  );
}

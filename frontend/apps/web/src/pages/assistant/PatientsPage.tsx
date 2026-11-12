import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Card, PageHeader, useToast } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { PageState } from '../../components/PageState';
import { DuplicatePatientsCard } from '../../components/DuplicatePatientsCard';
import { useAssistantSession } from '../../context/AssistantSessionContext';
import { usePortalT } from '../../context/PortalI18nContext';
import { usePatients, useQueueActions } from '../../hooks/clinical';

export default function PatientsPage() {
  const t = usePortalT();
  const { showToast } = useToast();
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  const { context } = useAssistantSession();
  const { data, isLoading, error, refetch } = usePatients(q);
  const patients = data?.items ?? [];
  const { checkIn } = useQueueActions(context?.chamberId);

  const handleCheckIn = (patientId: string, name: string) => {
    checkIn.mutate({ patientId }, {
      onSuccess: (result) => {
        showToast(`${name} checked in — token ${(result as { token?: string })?.token ?? 'assigned'}`);
      },
      onError: () => showToast(`Could not check in ${name}`),
    });
  };

  return (
    <AssistantPortal activePage="patients" title="Patient Directory">
      <PageHeader title={t('patients.title', 'Patient directory')} subtitle={t('patients.subtitle', 'Search-only — assistants cannot view clinical history')} />
      <DuplicatePatientsCard />
      <PageState loading={isLoading} error={error} onRetry={() => refetch()}>
        <Card>
          {patients.length === 0 ? (
            <p className="muted" style={{ padding: 20 }}>
              {t('common.noPatientsFound', 'No patients found')}
            </p>
          ) : (
            patients.map((p) => (
              <div key={p.id} className="qrow">
                <div className="avatar-init" style={{ width: 42, height: 42, background: 'linear-gradient(135deg,#8CB9F3,#252B60)' }}>
                  {p.init}
                </div>
                <div style={{ flex: 1 }}>
                  <Link to={`/desk/patients/${p.id}`} className="nm" style={{ textDecoration: 'none', color: 'inherit' }}>
                    {p.name}
                  </Link>
                  <div className="meta">
                    {p.phone} · {p.age}y · {p.blood}
                  </div>
                </div>
                <Badge variant="blue">{p.id}</Badge>
                <button type="button" className="btn btn-ghost btn-sm" disabled={checkIn.isPending} onClick={() => handleCheckIn(p.id, p.name)}>
                  {t('common.checkIn', 'Check in')}
                </button>
              </div>
            ))
          )}
        </Card>
      </PageState>
    </AssistantPortal>
  );
}

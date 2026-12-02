import { useState } from 'react';
import { Badge, Card, PageHeader } from '@connected-care/ui';
import { AssistantPortal } from '../../layouts/AssistantPortal';
import { PageState } from '../../components/PageState';
import { InitialDiagnosisField, resolveInitialDiagnosis } from '../../components/InitialDiagnosisField';
import { useAssistantSession } from '../../context/AssistantSessionContext';
import { usePortalT } from '../../context/PortalI18nContext';
import { useQueueActions, useQueueState } from '../../hooks/clinical';
import { printQueueTicket } from '../../lib/queue-ticket';

export default function QueuePage() {
  const t = usePortalT();
  const { activeDoctorName, activeChamberName, context, isLoading: sessionLoading } = useAssistantSession();
  const chamberId = context?.chamberId;
  const { data, isLoading, error, refetch } = useQueueState(chamberId);
  const pageLoading = sessionLoading || (Boolean(chamberId) && isLoading);
  const { setDiagnosis: saveQueueDiagnosis } = useQueueActions(chamberId);
  const waiting = data?.waiting ?? [];
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dxValue, setDxValue] = useState('');
  const [dxOther, setDxOther] = useState('');

  const saveDiagnosis = (entryId: string) => {
    const initialDiagnosis = resolveInitialDiagnosis(dxValue, dxOther);
    if (!initialDiagnosis) return;
    saveQueueDiagnosis.mutate(
      { entryId, initialDiagnosis },
      {
        onSuccess: () => {
          setEditingId(null);
          setDxValue('');
          setDxOther('');
        },
      },
    );
  };

  return (
    <AssistantPortal activePage="queue" title="Queue">
      <PageHeader
        title={t('queue.title', 'Reception queue')}
        subtitle={
          chamberId
            ? `${waiting.length} ${t('common.waitingCount', 'waiting')} · ${activeDoctorName} · ${activeChamberName}`
            : t('queue.noChamberSubtitle', 'No chamber linked to your account')
        }
      />
      {!sessionLoading && !chamberId ? (
        <Card>
          <p className="muted desk-empty">
            {t(
              'queue.noChamberAssigned',
              'No chamber is linked to your account yet. Ask a clinic administrator to link you to a doctor and chamber before managing the reception queue.',
            )}
          </p>
        </Card>
      ) : (
      <PageState loading={pageLoading} error={error} onRetry={() => refetch()}>
        {data?.current && (
          <div className="card desk-current">
            <div className="card-h">
              <h3>{t('queue.withDoctorNow', 'With doctor now')}</h3>
              <Badge variant="blue">{t('common.inConsultation', 'In consultation')}</Badge>
            </div>
            <div className="desk-current-body">
              <div className="token">{data.current.token}</div>
              <div className="grow">
                <div className="desk-name">{data.current.name}</div>
                <div className="meta">{data.current.meta}</div>
                {data.current.initialDiagnosis && (
                  <div className="desk-dx">
                    Dx: {data.current.initialDiagnosis}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        <Card>
          <div className="card-h">
            <h3>{t('queue.waitingForDoctor', 'Waiting for doctor')}</h3>
            <Badge variant="yellow">{waiting.length}</Badge>
          </div>
          {waiting.length === 0 ? (
            <p className="muted desk-empty">
              {t('queue.queueEmptyRegister', 'Queue is empty — register a patient to get started')}
            </p>
          ) : (
            waiting.map((row) => (
              <div key={row.id} className="desk-row">
                <div className="desk-row-main">
                  <div className="desk-token">
                    {row.token}
                  </div>
                  <div className="grow">
                    <div className="desk-name">{row.name}</div>
                    <div className="desk-meta">{row.meta}</div>
                    {row.initialDiagnosis ? (
                      <div className="desk-dx">
                        Dx: {row.initialDiagnosis}
                      </div>
                    ) : (
                      <div className="desk-nodx">{t('common.noInitialDx', 'No initial diagnosis')}</div>
                    )}
                  </div>
                  <Badge variant="yellow">{t('common.waiting', 'Waiting')}</Badge>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() =>
                      printQueueTicket({
                        token: row.token,
                        patientName: row.name,
                        chamberName: activeChamberName,
                        doctorName: activeDoctorName,
                        meta: row.meta,
                      })
                    }
                  >
                    Print ticket
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setEditingId(row.id);
                      setDxValue(row.initialDiagnosis ?? '');
                      setDxOther('');
                    }}
                  >
                    {row.initialDiagnosis ? t('common.editDx', 'Edit Dx') : t('common.addDx', 'Add Dx')}
                  </button>
                </div>
                {editingId === row.id && (
                  <div className="desk-dx-form">
                    <InitialDiagnosisField
                      value={dxValue}
                      onChange={setDxValue}
                      otherValue={dxOther}
                      onOtherChange={setDxOther}
                      required
                    />
                    <div className="cc-row g2">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingId(null)}>
                        {t('common.cancel', 'Cancel')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!resolveInitialDiagnosis(dxValue, dxOther) || saveQueueDiagnosis.isPending}
                        onClick={() => saveDiagnosis(row.id)}
                      >
                        {t('common.save', 'Save')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </Card>
      </PageState>
      )}
    </AssistantPortal>
  );
}

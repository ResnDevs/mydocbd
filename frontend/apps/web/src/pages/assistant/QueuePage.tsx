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
  const pageLoading = isLoading || sessionLoading || !chamberId;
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
        subtitle={`${waiting.length} ${t('common.waitingCount', 'waiting')} · ${activeDoctorName} · ${activeChamberName}`}
      />
      <PageState loading={pageLoading} error={error} onRetry={() => refetch()}>
        {data?.current && (
          <div className="card" style={{ marginBottom: 18, borderLeft: '4px solid var(--color-primary)' }}>
            <div className="card-h">
              <h3>{t('queue.withDoctorNow', 'With doctor now')}</h3>
              <Badge variant="blue">{t('common.inConsultation', 'In consultation')}</Badge>
            </div>
            <div style={{ padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div className="token">{data.current.token}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{data.current.name}</div>
                <div className="meta">{data.current.meta}</div>
                {data.current.initialDiagnosis && (
                  <div style={{ fontSize: 12.5, color: 'var(--color-primary)', marginTop: 4 }}>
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
            <p className="muted" style={{ padding: '16px 20px' }}>
              {t('queue.queueEmptyRegister', 'Queue is empty — register a patient to get started')}
            </p>
          ) : (
            waiting.map((row) => (
              <div key={row.id} style={{ padding: '13px 20px', borderBottom: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 10,
                      background: 'var(--tint-blue)',
                      color: '#2563A8',
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 700,
                    }}
                  >
                    {row.token}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{row.name}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>{row.meta}</div>
                    {row.initialDiagnosis ? (
                      <div style={{ fontSize: 12.5, color: 'var(--color-primary)', marginTop: 4 }}>
                        Dx: {row.initialDiagnosis}
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--color-orange)', marginTop: 4 }}>{t('common.noInitialDx', 'No initial diagnosis')}</div>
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
                  <div style={{ marginTop: 12, maxWidth: 420 }}>
                    <InitialDiagnosisField
                      value={dxValue}
                      onChange={setDxValue}
                      otherValue={dxOther}
                      onOtherChange={setDxOther}
                      required
                    />
                    <div style={{ display: 'flex', gap: 8 }}>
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
    </AssistantPortal>
  );
}

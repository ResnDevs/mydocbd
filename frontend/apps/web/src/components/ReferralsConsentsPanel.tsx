import { useState } from 'react';
import { Badge, Card, useToast } from '@connected-care/ui';
import { usePortalT } from '../context/PortalI18nContext';
import { openHtmlReceipt } from '../lib/openReceipt';
import { useCreateConsent, useCreateReferral, usePatientConsents, usePatientReferrals } from '../hooks/clinical';

type Props = { patientId: string };

export function ReferralsConsentsPanel({ patientId }: Props) {
  const t = usePortalT();
  const { showToast } = useToast();
  const { data: referrals = [] } = usePatientReferrals(patientId);
  const { data: consents = [] } = usePatientConsents(patientId);
  const createReferral = useCreateReferral(patientId);
  const createConsent = useCreateConsent(patientId);

  const [showReferralForm, setShowReferralForm] = useState(false);
  const [refForm, setRefForm] = useState({ toSpecialist: '', toFacility: '', reason: '', notes: '', urgency: 'routine' });

  const submitReferral = async () => {
    if (!refForm.toSpecialist.trim() || !refForm.reason.trim()) {
      showToast('Specialist and reason are required');
      return;
    }
    try {
      const res = await createReferral.mutateAsync(refForm);
      setShowReferralForm(false);
      setRefForm({ toSpecialist: '', toFacility: '', reason: '', notes: '', urgency: 'routine' });
      showToast('Referral created');
      void openHtmlReceipt(`/patients/${patientId}/referrals/${(res as { id: string }).id}/receipt`).catch(() =>
        showToast('Referral saved — allow pop-ups to print'),
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not create referral');
    }
  };

  const recordTreatmentConsent = async () => {
    try {
      await createConsent.mutateAsync({ consentType: 'treatment', version: 'v1', agreed: true });
      showToast('Treatment consent recorded');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not record consent');
    }
  };

  return (
    <div style={{ marginBottom: 18, display: 'grid', gap: 18 }}>
      <Card>
        <div className="card-h">
          <h3>{t('patientHistory.referrals', 'Referral letters')}</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowReferralForm((v) => !v)}>
            + {t('patientHistory.newReferral', 'New referral')}
          </button>
        </div>
        {showReferralForm && (
          <div style={{ padding: '0 20px 16px', display: 'grid', gap: 10, maxWidth: 520 }}>
            <input className="input" placeholder={t('patientHistory.specialist', 'Specialist / department *')} value={refForm.toSpecialist} onChange={(e) => setRefForm({ ...refForm, toSpecialist: e.target.value })} />
            <input className="input" placeholder={t('patientHistory.facility', 'Hospital / facility (optional)')} value={refForm.toFacility} onChange={(e) => setRefForm({ ...refForm, toFacility: e.target.value })} />
            <textarea className="input" rows={2} placeholder={t('patientHistory.reason', 'Reason for referral *')} value={refForm.reason} onChange={(e) => setRefForm({ ...refForm, reason: e.target.value })} />
            <textarea className="input" rows={2} placeholder={t('patientHistory.notes', 'Notes (optional)')} value={refForm.notes} onChange={(e) => setRefForm({ ...refForm, notes: e.target.value })} />
            <select className="input" value={refForm.urgency} onChange={(e) => setRefForm({ ...refForm, urgency: e.target.value })}>
              <option value="routine">{t('patientHistory.urgencyRoutine', 'Routine')}</option>
              <option value="urgent">{t('patientHistory.urgencyUrgent', 'Urgent')}</option>
              <option value="emergency">{t('patientHistory.urgencyEmergency', 'Emergency')}</option>
            </select>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={createReferral.isPending} onClick={() => void submitReferral()}>
                {t('patientHistory.createPrint', 'Create & print')}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowReferralForm(false)}>{t('common.cancel', 'Cancel')}</button>
            </div>
          </div>
        )}
        {referrals.length === 0 ? (
          <p className="muted" style={{ padding: '0 20px 16px' }}>{t('patientHistory.noReferrals', 'No referrals yet')}</p>
        ) : (
          referrals.map((r) => (
            <div key={r.id} style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', gap: 12, alignItems: 'center' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{r.toSpecialist}</div>
                <div className="muted" style={{ fontSize: 12 }}>{r.reason} · {new Date(r.createdAt).toLocaleDateString()}</div>
              </div>
              <Badge variant={r.urgency === 'emergency' ? 'danger' : r.urgency === 'urgent' ? 'orange' : 'blue'}>{r.urgency}</Badge>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void openHtmlReceipt(`/patients/${patientId}/referrals/${r.id}/receipt`).catch(() => showToast('Could not open referral'))}>
                {t('common.receipt', 'Print / PDF')}
              </button>
            </div>
          ))
        )}
      </Card>

      <Card>
        <div className="card-h">
          <h3>{t('patientHistory.consents', 'Consent log')}</h3>
          <button type="button" className="btn btn-soft btn-sm" disabled={createConsent.isPending} onClick={() => void recordTreatmentConsent()}>
            + {t('patientHistory.recordConsent', 'Record treatment consent')}
          </button>
        </div>
        {consents.length === 0 ? (
          <p className="muted" style={{ padding: '0 20px 16px' }}>{t('patientHistory.noConsents', 'No consent records yet')}</p>
        ) : (
          consents.map((c) => (
            <div key={c.id} style={{ padding: '11px 20px', borderTop: '1px solid var(--color-border)', fontSize: 13, display: 'flex', gap: 12, alignItems: 'center' }}>
              <Badge variant={c.agreed ? 'success' : 'orange'}>{c.consentType}</Badge>
              <span>{c.version}</span>
              <span className="muted" style={{ flex: 1 }}>{c.recordedByName ?? '—'}</span>
              <span className="muted">{new Date(c.createdAt).toLocaleString()}</span>
            </div>
          ))
        )}
      </Card>
    </div>
  );
}

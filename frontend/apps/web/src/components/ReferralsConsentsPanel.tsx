import { useState } from 'react';
import { Badge, Card, useToast } from '@connected-care/ui';
import { usePortalT } from '../context/PortalI18nContext';
import { openHtmlReceipt } from '../lib/openReceipt';
import {
  useCreateCertificate,
  useCreateConsent,
  useCreateReferral,
  usePatientCertificates,
  usePatientConsents,
  usePatientReferrals,
} from '../hooks/clinical';

type Props = { patientId: string };

const CERT_LABELS: Record<string, string> = {
  sick_leave: 'Sick leave',
  fitness: 'Fitness',
  travel: 'Travel',
  other: 'Other',
};

export function ReferralsConsentsPanel({ patientId }: Props) {
  const t = usePortalT();
  const { showToast } = useToast();
  const { data: referrals = [] } = usePatientReferrals(patientId);
  const { data: consents = [] } = usePatientConsents(patientId);
  const { data: certificates = [] } = usePatientCertificates(patientId);
  const createReferral = useCreateReferral(patientId);
  const createConsent = useCreateConsent(patientId);
  const createCertificate = useCreateCertificate(patientId);

  const [showReferralForm, setShowReferralForm] = useState(false);
  const [refForm, setRefForm] = useState({ toSpecialist: '', toFacility: '', reason: '', notes: '', urgency: 'routine' });
  const [showCertForm, setShowCertForm] = useState(false);
  const [certForm, setCertForm] = useState({
    certType: 'sick_leave',
    diagnosis: '',
    fromDate: '',
    toDate: '',
    days: '3',
    remarks: '',
  });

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

  const submitCertificate = async () => {
    try {
      const res = await createCertificate.mutateAsync({
        certType: certForm.certType,
        diagnosis: certForm.diagnosis.trim() || undefined,
        fromDate: certForm.fromDate || undefined,
        toDate: certForm.toDate || undefined,
        days: Number(certForm.days) || undefined,
        remarks: certForm.remarks.trim() || undefined,
      });
      setShowCertForm(false);
      showToast('Certificate issued');
      void openHtmlReceipt(`/patients/${patientId}/certificates/${(res as { id: string }).id}/receipt`).catch(() =>
        showToast('Saved — allow pop-ups to print'),
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not create certificate');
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
          <h3>Medical certificates</h3>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCertForm((v) => !v)}>
            + Issue certificate
          </button>
        </div>
        {showCertForm && (
          <div style={{ padding: '0 20px 16px', display: 'grid', gap: 10, maxWidth: 520 }}>
            <select className="input" value={certForm.certType} onChange={(e) => setCertForm({ ...certForm, certType: e.target.value })}>
              <option value="sick_leave">Sick leave / medical leave</option>
              <option value="fitness">Fitness to work / study</option>
              <option value="travel">Fitness to travel</option>
              <option value="other">Other</option>
            </select>
            <input className="input" placeholder="Diagnosis / condition" value={certForm.diagnosis} onChange={(e) => setCertForm({ ...certForm, diagnosis: e.target.value })} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input className="input" type="date" style={{ flex: 1 }} value={certForm.fromDate} onChange={(e) => setCertForm({ ...certForm, fromDate: e.target.value })} />
              <input className="input" type="date" style={{ flex: 1 }} value={certForm.toDate} onChange={(e) => setCertForm({ ...certForm, toDate: e.target.value })} />
              <input className="input" type="number" min={1} style={{ width: 100 }} placeholder="Days" value={certForm.days} onChange={(e) => setCertForm({ ...certForm, days: e.target.value })} />
            </div>
            <textarea className="input" rows={2} placeholder="Remarks (optional)" value={certForm.remarks} onChange={(e) => setCertForm({ ...certForm, remarks: e.target.value })} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={createCertificate.isPending} onClick={() => void submitCertificate()}>
                Create & print
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowCertForm(false)}>Cancel</button>
            </div>
          </div>
        )}
        {certificates.length === 0 ? (
          <p className="muted" style={{ padding: '0 20px 16px' }}>No certificates yet</p>
        ) : (
          certificates.map((c) => (
            <div key={c.id} style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', gap: 12, alignItems: 'center' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{CERT_LABELS[c.certType] ?? c.certType}</div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {c.diagnosis || '—'}
                  {c.days ? ` · ${c.days}d` : ''}
                  {' · '}
                  {new Date(c.createdAt).toLocaleDateString()}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void openHtmlReceipt(`/patients/${patientId}/certificates/${c.id}/receipt`).catch(() => showToast('Could not open'))}
              >
                Print / PDF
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

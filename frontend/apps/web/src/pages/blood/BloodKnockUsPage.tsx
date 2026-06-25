import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card } from '@connected-care/ui';
import {
  BLOOD_GROUPS,
  BLOOD_URGENCIES,
  submitBloodRequest,
  validateKnockUsForm,
} from '../../lib/blood';
import { BloodFormField } from '../../components/blood/BloodFormField';
import { BloodSuccessCard } from '../../components/blood/BloodSuccessCard';
import { usePageMeta } from '../../hooks/usePageMeta';

export default function BloodKnockUsPage() {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    patientName: '',
    contactPerson: '',
    mobile: '',
    bloodGroup: 'O+',
    bagsNeeded: 1,
    hospitalName: '',
    hospitalAddress: '',
    reason: '',
    urgency: 'normal',
    notes: '',
    requesterEmail: '',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState('');

  usePageMeta({
    title: t('knockUs.metaTitle'),
    description: t('knockUs.metaDescription'),
    path: '/blood/knock-us',
  });

  const set = (k: string, v: string | number) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErrors((e) => {
      const next = { ...e };
      delete next[k];
      return next;
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateKnockUsForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await submitBloodRequest(form);
      setDone(res.id);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t('errors.submitFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <BloodSuccessCard
        title={t('knockUs.successTitle')}
        reference={done}
        referenceLabel={t('success.reference')}
        message={t('knockUs.successMessage')}
        actionHref="/blood/guidelines"
        actionLabel={t('knockUs.successAction')}
      />
    );
  }

  return (
    <div>
      <h1>{t('knockUs.title')}</h1>
      <p className="blood-page-lede">{t('knockUs.lede')}</p>
      <Card>
        <form onSubmit={(e) => void submit(e)} className="blood-form" noValidate>
          <div className="blood-form-grid">
            <BloodFormField label={t('knockUs.patientName')} htmlFor="patientName" required error={fieldErrors.patientName ? t(fieldErrors.patientName) : undefined}>
              <input
                id="patientName"
                className="input"
                required
                value={form.patientName}
                onChange={(e) => set('patientName', e.target.value)}
              />
            </BloodFormField>
            <BloodFormField
              label={t('knockUs.contactPerson')}
              htmlFor="contactPerson"
              required
              hint={t('knockUs.contactHint')}
              error={fieldErrors.contactPerson ? t(fieldErrors.contactPerson) : undefined}
            >
              <input
                id="contactPerson"
                className="input"
                required
                value={form.contactPerson}
                onChange={(e) => set('contactPerson', e.target.value)}
              />
            </BloodFormField>
            <BloodFormField label={t('knockUs.mobile')} htmlFor="mobile" required error={fieldErrors.mobile ? t(fieldErrors.mobile) : undefined}>
              <input
                id="mobile"
                className="input"
                required
                inputMode="tel"
                autoComplete="tel"
                value={form.mobile}
                onChange={(e) => set('mobile', e.target.value)}
                placeholder={t('knockUs.mobilePh')}
              />
            </BloodFormField>
            <BloodFormField label={t('knockUs.bloodGroup')} htmlFor="bloodGroup" required error={fieldErrors.bloodGroup ? t(fieldErrors.bloodGroup) : undefined}>
              <select id="bloodGroup" className="input" value={form.bloodGroup} onChange={(e) => set('bloodGroup', e.target.value)}>
                {BLOOD_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </BloodFormField>
            <BloodFormField label={t('knockUs.bagsNeeded')} htmlFor="bagsNeeded" required error={fieldErrors.bagsNeeded ? t(fieldErrors.bagsNeeded) : undefined}>
              <input
                id="bagsNeeded"
                className="input"
                type="number"
                min={1}
                max={20}
                required
                value={form.bagsNeeded}
                onChange={(e) => set('bagsNeeded', Number(e.target.value))}
              />
            </BloodFormField>
            <BloodFormField
              label={t('knockUs.urgency')}
              htmlFor="urgency"
              required
              hint={t(`urgency.${form.urgency}`)}
            >
              <select id="urgency" className="input" value={form.urgency} onChange={(e) => set('urgency', e.target.value)}>
                {BLOOD_URGENCIES.map((u) => (
                  <option key={u} value={u}>
                    {t(`urgency.${u}`)}
                  </option>
                ))}
              </select>
            </BloodFormField>
          </div>
          <BloodFormField label={t('knockUs.hospitalName')} htmlFor="hospitalName" required error={fieldErrors.hospitalName ? t(fieldErrors.hospitalName) : undefined}>
            <input
              id="hospitalName"
              className="input"
              required
              value={form.hospitalName}
              onChange={(e) => set('hospitalName', e.target.value)}
            />
          </BloodFormField>
          <BloodFormField label={t('knockUs.hospitalAddress')} htmlFor="hospitalAddress" hint={t('knockUs.hospitalHint')}>
            <input
              id="hospitalAddress"
              className="input"
              value={form.hospitalAddress}
              onChange={(e) => set('hospitalAddress', e.target.value)}
            />
          </BloodFormField>
          <BloodFormField
            label={t('knockUs.reason')}
            htmlFor="reason"
            required
            hint={t('knockUs.reasonHint')}
            error={fieldErrors.reason ? t(fieldErrors.reason) : undefined}
          >
            <textarea
              id="reason"
              className="input"
              required
              rows={3}
              value={form.reason}
              onChange={(e) => set('reason', e.target.value)}
            />
          </BloodFormField>
          <BloodFormField label={t('knockUs.notes')} htmlFor="notes">
            <textarea id="notes" className="input" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </BloodFormField>
          <BloodFormField
            label={t('knockUs.email')}
            htmlFor="requesterEmail"
            hint={t('knockUs.emailHint')}
            error={fieldErrors.requesterEmail ? t(fieldErrors.requesterEmail) : undefined}
          >
            <input
              id="requesterEmail"
              className="input"
              type="email"
              autoComplete="email"
              value={form.requesterEmail}
              onChange={(e) => set('requesterEmail', e.target.value)}
            />
          </BloodFormField>
          {err && (
            <p className="blood-form-error" role="alert">
              {err}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg" disabled={busy} aria-busy={busy}>
            {busy ? t('knockUs.submitting') : t('knockUs.submit')}
          </button>
          <p className="form-hint" style={{ margin: 0 }}>
            {t('knockUs.consent')}{' '}
            <Link to="/blood/guidelines">{t('knockUs.readGuidelines')}</Link>
          </p>
        </form>
      </Card>
    </div>
  );
}

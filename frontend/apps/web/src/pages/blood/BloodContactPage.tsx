import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card } from '@connected-care/ui';
import { submitBloodContact, validateContactForm } from '../../lib/blood';
import { BloodFormField } from '../../components/blood/BloodFormField';
import { BloodSuccessCard } from '../../components/blood/BloodSuccessCard';
import { usePageMeta } from '../../hooks/usePageMeta';

export default function BloodContactPage() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: '', mobile: '', email: '', subject: '', message: '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  usePageMeta({
    title: t('contact.metaTitle'),
    description: t('contact.metaDescription'),
    path: '/blood/contact',
  });

  const update = (k: string, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setFieldErrors((e) => {
      const next = { ...e };
      delete next[k];
      return next;
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateContactForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await submitBloodContact(form);
      setDone(true);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : t('errors.contactFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <BloodSuccessCard
        title={t('contact.successTitle')}
        message={t('contact.successMessage')}
        actionHref="/blood"
        actionLabel={t('contact.successAction')}
      />
    );
  }

  return (
    <div>
      <h1>{t('contact.title')}</h1>
      <p className="blood-page-lede">
        {t('contact.lede')}{' '}
        <Link to="/blood/knock-us">{t('contact.knockUsLink')}</Link>.
      </p>
      <Card>
        <form onSubmit={(e) => void submit(e)} className="blood-form" style={{ maxWidth: 560 }} noValidate>
          <BloodFormField label={t('contact.name')} htmlFor="name" required error={fieldErrors.name ? t(fieldErrors.name) : undefined}>
            <input id="name" className="input" required value={form.name} onChange={(e) => update('name', e.target.value)} />
          </BloodFormField>
          <BloodFormField label={t('contact.mobile')} htmlFor="mobile" required error={fieldErrors.mobile ? t(fieldErrors.mobile) : undefined}>
            <input
              id="mobile"
              className="input"
              required
              inputMode="tel"
              value={form.mobile}
              onChange={(e) => update('mobile', e.target.value)}
              placeholder={t('knockUs.mobilePh')}
            />
          </BloodFormField>
          <BloodFormField label={t('contact.email')} htmlFor="email" hint={t('contact.emailHint')} error={fieldErrors.email ? t(fieldErrors.email) : undefined}>
            <input
              id="email"
              className="input"
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
            />
          </BloodFormField>
          <BloodFormField label={t('contact.subject')} htmlFor="subject" required error={fieldErrors.subject ? t(fieldErrors.subject) : undefined}>
            <input id="subject" className="input" required value={form.subject} onChange={(e) => update('subject', e.target.value)} />
          </BloodFormField>
          <BloodFormField label={t('contact.message')} htmlFor="message" required error={fieldErrors.message ? t(fieldErrors.message) : undefined}>
            <textarea
              id="message"
              className="input"
              required
              rows={5}
              value={form.message}
              onChange={(e) => update('message', e.target.value)}
            />
          </BloodFormField>
          {err && (
            <p className="blood-form-error" role="alert">
              {err}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy} aria-busy={busy}>
            {busy ? t('contact.sending') : t('contact.send')}
          </button>
        </form>
      </Card>
    </div>
  );
}

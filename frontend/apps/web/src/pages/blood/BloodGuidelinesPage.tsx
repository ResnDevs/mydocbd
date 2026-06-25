import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card } from '@connected-care/ui';
import { fetchBloodStats } from '../../lib/blood';
import { usePageMeta } from '../../hooks/usePageMeta';

const faqKeys = ['faq1', 'faq2', 'faq3', 'faq4', 'faq5'] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="blood-guideline-card">
      <h2>{title}</h2>
      {children}
    </Card>
  );
}

export default function BloodGuidelinesPage() {
  const { t } = useTranslation();
  const [hotline, setHotline] = useState('01711 000 000');

  usePageMeta({
    title: t('guidelines.metaTitle'),
    description: t('guidelines.metaDescription'),
    path: '/blood/guidelines',
  });

  useEffect(() => {
    fetchBloodStats()
      .then((s) => setHotline(s.emergencyHotline))
      .catch(() => undefined);
  }, []);

  return (
    <div>
      <h1>{t('guidelines.title')}</h1>
      <p className="blood-page-lede">{t('guidelines.lede')}</p>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 24 }}>
        <Link className="btn btn-primary" to="/blood/knock-us">
          {t('guidelines.knockUs')}
        </Link>
        <Link className="btn btn-ghost" to="/blood/search">
          {t('guidelines.searchDonors')}
        </Link>
        <Link className="btn btn-ghost" to="/blood/contact">
          {t('guidelines.contactUs')}
        </Link>
      </div>

      <div className="blood-guidelines-grid">
        <Section title={t('guidelines.eligibility')}>
          <ul style={{ lineHeight: 1.8, paddingLeft: 20, margin: 0 }}>
            <li>{t('guidelines.eligibilityLi1')}</li>
            <li>{t('guidelines.eligibilityLi2')}</li>
            <li>{t('guidelines.eligibilityLi3')}</li>
            <li>{t('guidelines.eligibilityLi4')}</li>
            <li>{t('guidelines.eligibilityLi5')}</li>
          </ul>
        </Section>

        <Section title={t('guidelines.intervals')}>
          <p style={{ marginTop: 0 }}>{t('guidelines.intervalsIntro')}</p>
          <ul style={{ lineHeight: 1.8, paddingLeft: 20, margin: 0 }}>
            <li>
              <strong>{t('guidelines.wholeBlood')}</strong> {t('guidelines.wholeBloodVal')}
            </li>
            <li>
              <strong>{t('guidelines.platelets')}</strong> {t('guidelines.plateletsVal')}
            </li>
          </ul>
        </Section>

        <Section title={t('guidelines.precautions')}>
          <ul style={{ lineHeight: 1.8, paddingLeft: 20, margin: 0 }}>
            <li>{t('guidelines.precautionsLi1')}</li>
            <li>{t('guidelines.precautionsLi2')}</li>
            <li>{t('guidelines.precautionsLi3')}</li>
            <li>{t('guidelines.precautionsLi4')}</li>
          </ul>
        </Section>

        <Section title={t('guidelines.emergency')}>
          <p style={{ marginTop: 0 }}>
            <strong>{t('guidelines.hotline')}</strong> {hotline} {t('guidelines.hotlineSuffix')}
          </p>
          <p>
            <strong>{t('guidelines.national')}</strong> {t('guidelines.nationalVal')}
          </p>
          <p style={{ marginBottom: 0 }}>
            <strong>{t('guidelines.adminContact')}</strong>{' '}
            {t('guidelines.adminContactIntro')}{' '}
            <Link to="/blood/contact">{t('guidelines.contactForm')}</Link>{' '}
            {t('guidelines.adminContactMid')}{' '}
            <Link to="/blood/knock-us">{t('guidelines.knockUs')}</Link>{' '}
            {t('guidelines.adminContactOutro')}
          </p>
        </Section>

        <Section title={t('guidelines.faqs')}>
          <dl className="blood-faq" style={{ margin: 0 }}>
            {faqKeys.map((key) => (
              <div key={key} className="blood-faq-item">
                <dt>{t(`guidelines.${key}q`)}</dt>
                <dd>{t(`guidelines.${key}a`)}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>
    </div>
  );
}

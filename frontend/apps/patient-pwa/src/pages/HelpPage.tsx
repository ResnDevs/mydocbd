import { Link } from 'react-router-dom';
import { patientScreenPath } from '@/lib/patient-routes';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { patientHelpFaqs } from '@/data/helpFaqs';

export function HelpPage() {
  const { t } = useTranslation();

  return (
    <div className="pd-help">
      <header className="pd-help-top">
        <Link to={patientScreenPath('home')} className="pd-help-back" aria-label="Back">
          <Icon name="chev" size={20} style={{ transform: 'rotate(180deg)' }} />
        </Link>
        <h1>{t('help.title', { defaultValue: 'Help & FAQ' })}</h1>
      </header>
      <p className="pd-help-sub">
        {t('help.subtitle', { defaultValue: 'Patient app · Connected Care support' })}
      </p>
      <div className="pd-help-list">
        {patientHelpFaqs.map((item) => (
          <details key={item.q} className="pd-faq">
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
      <Link to={patientScreenPath('home')} className="btn btn-soft" style={{ width: '100%', marginTop: 20, justifyContent: 'center' }}>
        ← {t('help.backHome', { defaultValue: 'Back to home' })}
      </Link>
    </div>
  );
}

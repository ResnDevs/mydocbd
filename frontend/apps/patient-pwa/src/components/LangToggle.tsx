import { useTranslation } from 'react-i18next';
import { setLanguage } from '@/i18n';

interface LangToggleProps {
  dark?: boolean;
}

export function LangToggle({ dark = false }: LangToggleProps) {
  const { i18n, t } = useTranslation();
  const lang = i18n.language === 'bn' ? 'bn' : 'en';

  return (
    <div className={`lang-toggle ${dark ? '' : 'dark'}`}>
      <button
        type="button"
        className={lang === 'en' ? 'on' : ''}
        onClick={() => setLanguage('en')}
      >
        {t('lang.en')}
      </button>
      <button
        type="button"
        className={`${lang === 'bn' ? 'on' : ''} bn`}
        onClick={() => setLanguage('bn')}
      >
        {t('lang.bn')}
      </button>
    </div>
  );
}

export function DesktopLangToggle() {
  const { i18n, t } = useTranslation();
  const lang = i18n.language === 'bn' ? 'bn' : 'en';

  return (
    <div className="pd-seg">
      <button
        type="button"
        className={lang === 'en' ? 'on' : ''}
        onClick={() => setLanguage('en')}
      >
        {t('lang.en')}
      </button>
      <button
        type="button"
        className={lang === 'bn' ? 'on' : ''}
        onClick={() => setLanguage('bn')}
        style={{ fontFamily: 'var(--font-bn)' }}
      >
        বাংলা
      </button>
    </div>
  );
}

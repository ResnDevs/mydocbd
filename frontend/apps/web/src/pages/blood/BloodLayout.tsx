import { I18nextProvider, useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router-dom';
import bloodI18n, { setBloodLanguage } from '../../i18n/blood';

const links: { href: string; labelKey: string; exact?: boolean }[] = [
  { href: '/blood', labelKey: 'nav.overview', exact: true },
  { href: '/blood/search', labelKey: 'nav.search' },
  { href: '/blood/knock-us', labelKey: 'nav.knockUs' },
  { href: '/blood/contact', labelKey: 'nav.contact' },
  { href: '/blood/guidelines', labelKey: 'nav.guidelines' },
];

function BloodLayoutInner() {
  const { pathname } = useLocation();
  const { t, i18n } = useTranslation();
  const isBn = i18n.language === 'bn';

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const toggleLang = () => setBloodLanguage(isBn ? 'en' : 'bn');

  return (
    <div className={`lp${isBn ? ' bn' : ''}`} style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="lpnav">
        <div className="lpnav-in">
          <Link to="/" className="logo" style={{ textDecoration: 'none' }} aria-label="Connected Care home">
            C
          </Link>
          <Link to="/blood" className="brand" style={{ textDecoration: 'none', color: 'inherit' }}>
            {t('brand')}
          </Link>
          <nav className="lpnav-links" aria-label="Blood support">
            {links.map((l) => (
              <Link
                key={l.href}
                to={l.href}
                className={isActive(l.href, l.exact) ? 'blood-nav-active' : undefined}
                aria-current={isActive(l.href, l.exact) ? 'page' : undefined}
              >
                {t(l.labelKey)}
              </Link>
            ))}
          </nav>
          <div className="lpnav-cta">
            <button type="button" className="lpbtn lpbtn-ghost btn-sm" onClick={toggleLang} aria-label="Toggle language">
              {t('langToggle')}
            </button>
            <Link className="lpbtn lpbtn-danger" to="/blood/knock-us">
              {t('nav.knockUsCta')}
            </Link>
            <Link className="lpbtn lpbtn-ghost" to="/login">
              {t('nav.login')}
            </Link>
          </div>
        </div>
      </header>
      <main className="wrap blood-main">
        <Outlet />
      </main>
    </div>
  );
}

export function BloodLayout() {
  return (
    <I18nextProvider i18n={bloodI18n}>
      <BloodLayoutInner />
    </I18nextProvider>
  );
}

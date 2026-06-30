import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Droplet, Heart, Phone, Shield } from 'lucide-react';
import { usePageMeta } from '../../hooks/usePageMeta';
import { fetchBloodStats } from '../../lib/blood';

export default function BloodHomePage() {
  const { t } = useTranslation();
  const [stats, setStats] = useState<{ donorCount: number; availableCount: number } | null>(null);

  usePageMeta({
    title: t('home.metaTitle'),
    description: t('home.metaDescription'),
    path: '/blood',
  });

  useEffect(() => {
    fetchBloodStats()
      .then((s) => setStats({ donorCount: s.donorCount, availableCount: s.availableCount }))
      .catch(() => setStats(null));
  }, []);

  return (
    <div>
      <span className="pill">
        <span className="newtag">{t('home.pillTag')}</span>
        {t('home.pill')}
      </span>
      {stats ? (
        <p className="blood-page-lede" style={{ marginTop: 8 }}>
          {t('home.donorStats', { count: stats.donorCount, available: stats.availableCount })}
        </p>
      ) : (
        <p className="blood-page-lede muted" style={{ marginTop: 8 }}>
          {t('home.donorStatsLoading')}
        </p>
      )}
      <div className="blood-hero">
        <h1>
          <span className="serif">{t('home.title')}</span>
        </h1>
        <p className="sub">{t('home.subtitle')}</p>
        <div className="hero-cta blood-hero-cta">
          <Link className="lpbtn lpbtn-danger lpbtn-lg" to="/blood/knock-us">
            {t('nav.knockUsCta')} <ArrowRight size={17} aria-hidden />
          </Link>
          <Link className="lpbtn lpbtn-ghost lpbtn-lg" to="/blood/search">
            {t('home.searchDonors')}
          </Link>
          <Link className="lpbtn lpbtn-ghost lpbtn-lg" to="/blood/register">
            Register as donor
          </Link>
        </div>
      </div>

      <section className="blood-grid">
        <div className="card blood-feature-card">
          <Droplet size={28} color="var(--color-primary)" aria-hidden />
          <h3>{t('home.featureSearchTitle')}</h3>
          <p>{t('home.featureSearchDesc')}</p>
          <Link to="/blood/search" className="btn btn-soft btn-sm">
            {t('home.featureSearchCta')}
          </Link>
        </div>
        <div className="card blood-feature-card">
          <Heart size={28} color="var(--color-danger)" aria-hidden />
          <h3>{t('home.featureKnockTitle')}</h3>
          <p>{t('home.featureKnockDesc')}</p>
          <Link to="/blood/knock-us" className="btn btn-soft btn-sm">
            {t('home.featureKnockCta')}
          </Link>
        </div>
        <div className="card blood-feature-card">
          <Phone size={28} color="#2563A8" aria-hidden />
          <h3>{t('home.featureGuideTitle')}</h3>
          <p>{t('home.featureGuideDesc')}</p>
          <Link to="/blood/guidelines" className="btn btn-soft btn-sm">
            {t('home.featureGuideCta')}
          </Link>
        </div>
      </section>

      <section className="card blood-mission">
        <Shield size={24} color="var(--color-primary)" aria-hidden style={{ marginBottom: 8 }} />
        <h2>{t('home.missionTitle')}</h2>
        <p>{t('home.missionBody')}</p>
        <ul>
          <li>{t('home.missionLi1')}</li>
          <li>{t('home.missionLi2')}</li>
          <li>{t('home.missionLi3')}</li>
        </ul>
        <div style={{ marginTop: 20, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link className="btn btn-primary" to="/blood/knock-us">
            {t('home.submitEmergency')}
          </Link>
          <Link className="btn btn-ghost" to="/blood/register">
            Register as donor
          </Link>
          <Link className="btn btn-ghost" to="/blood/contact">
            {t('home.askQuestion')}
          </Link>
        </div>
      </section>
    </div>
  );
}

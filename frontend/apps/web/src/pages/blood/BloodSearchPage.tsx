import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge, Card } from '@connected-care/ui';
import { BLOOD_GROUPS, searchBloodDonors, type BloodDonor } from '../../lib/blood';
import { PageState } from '../../components/PageState';
import { usePageMeta } from '../../hooks/usePageMeta';

export default function BloodSearchPage() {
  const { t } = useTranslation();
  const [bloodGroup, setBloodGroup] = useState('');
  const [district, setDistrict] = useState('');
  const [area, setArea] = useState('');
  const [availability, setAvailability] = useState('available');
  const [sort, setSort] = useState('district');
  const [donors, setDonors] = useState<BloodDonor[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [searched, setSearched] = useState(false);

  usePageMeta({
    title: t('search.metaTitle'),
    description: t('search.metaDescription'),
    path: '/blood/search',
  });

  const load = () => {
    setLoading(true);
    setError(null);
    setSearched(true);
    searchBloodDonors({ bloodGroup, district, area, availability, sort, limit: 50 })
      .then((r) => {
        setDonors(r.items);
        setTotal(r.total);
      })
      .catch((e) => setError(e instanceof Error ? e : new Error(t('errors.searchFailed'))))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const clearFilters = () => {
    setBloodGroup('');
    setDistrict('');
    setArea('');
    setAvailability('available');
    setSort('district');
  };

  return (
    <div>
      <h1>{t('search.title')}</h1>
      <p className="blood-page-lede">{t('search.lede')}</p>
      <Card>
        <div className="blood-filters">
          <div className="auth-field" style={{ margin: 0 }}>
            <label htmlFor="blood-group">{t('search.bloodGroup')}</label>
            <select id="blood-group" className="input" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
              <option value="">{t('search.any')}</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="auth-field" style={{ margin: 0 }}>
            <label htmlFor="district">{t('search.district')}</label>
            <input
              id="district"
              className="input"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder={t('search.districtPh')}
            />
          </div>
          <div className="auth-field" style={{ margin: 0 }}>
            <label htmlFor="area">{t('search.area')}</label>
            <input
              id="area"
              className="input"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder={t('search.areaPh')}
            />
          </div>
          <div className="auth-field" style={{ margin: 0 }}>
            <label htmlFor="availability">{t('search.availability')}</label>
            <select id="availability" className="input" value={availability} onChange={(e) => setAvailability(e.target.value)}>
              <option value="available">{t('search.available')}</option>
              <option value="unavailable">{t('search.unavailable')}</option>
              <option value="">{t('search.all')}</option>
            </select>
          </div>
          <div className="auth-field" style={{ margin: 0 }}>
            <label htmlFor="sort">{t('search.sortBy')}</label>
            <select id="sort" className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="district">{t('search.sortDistrict')}</option>
              <option value="bloodGroup">{t('search.sortGroup')}</option>
              <option value="donationCount">Most donations</option>
            </select>
          </div>
        </div>
        <div className="blood-filters-actions" style={{ padding: '0 20px 20px' }}>
          <button type="button" className="btn btn-primary" onClick={load}>
            {t('search.searchBtn')}
          </button>
          <button type="button" className="btn btn-ghost" onClick={clearFilters}>
            {t('search.clearBtn')}
          </button>
        </div>
      </Card>

      {searched && !loading && !error && donors.length > 0 && (
        <p className="blood-results-meta">
          {t('search.resultsMeta', { shown: donors.length, total })}
        </p>
      )}

      <PageState
        loading={loading}
        error={error}
        onRetry={load}
        empty={searched && donors.length === 0}
        emptyTitle={t('search.emptyTitle')}
        emptyMessage={t('search.emptyMessage')}
      >
        <div style={{ display: 'grid', gap: 12 }}>
          {donors.map((d) => (
            <Card key={d.id} className="blood-donor-card">
              <div className="blood-donor-card-inner">
                <div>
                  <strong>{d.name}</strong>
                  <div className="blood-donor-loc">
                    {[d.area, d.district, d.division].filter(Boolean).join(' · ') || t('search.locationUnknown')}
                  </div>
                  {d.lastDonationAt && (
                    <div className="blood-donor-meta">
                      {t('search.lastDonation', { date: d.lastDonationAt.slice(0, 10) })}
                    </div>
                  )}
                  {(d.donationCount ?? 0) > 0 && (
                    <div className="blood-donor-meta">
                      {d.donationCount} donation{(d.donationCount ?? 0) === 1 ? '' : 's'} recorded
                    </div>
                  )}
                </div>
                <div className="blood-donor-badges">
                  <Badge variant="danger">{d.bloodGroup}</Badge>
                  <div style={{ marginTop: 8, fontSize: 13 }}>
                    {d.availability === 'available' ? (
                      <Badge variant="success" dot={false}>
                        {t('search.available')}
                      </Badge>
                    ) : (
                      <Badge variant="muted" dot={false}>
                        {t('search.unavailable')}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </PageState>
      {searched && !loading && !error && donors.length === 0 && (
        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <Link className="btn btn-primary" to="/blood/knock-us">
            {t('search.knockUsCta')}
          </Link>
        </div>
      )}
    </div>
  );
}

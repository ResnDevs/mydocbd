import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Pill, Search, Star, X } from 'lucide-react';
import { Badge, Card } from '@connected-care/ui';
import { DoctorPortal } from '../../layouts/DoctorPortal';
import { usePortalT } from '../../context/PortalI18nContext';
import { toggleDrugFavorite, useDrugClasses, useDrugFavorites, useDrugStats, useDrugs } from '../../hooks/clinical';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';

interface TrayItem {
  name: string;
  generic: string;
}

const frequent = [
  { name: 'Napa', generic: 'Paracetamol 500mg', init: 'N', bg: 'var(--tint-mint)', color: '#3F7A68' },
  { name: 'Amdocal', generic: 'Amlodipine 5mg', init: 'A', bg: 'var(--tint-blue)', color: '#2563A8' },
  { name: 'Comet', generic: 'Metformin 500mg', init: 'C', bg: 'var(--tint-pink)', color: '#8a3556' },
  { name: 'Seclo', generic: 'Omeprazole 20mg', init: 'S', bg: 'var(--tint-yellow)', color: '#8A7515' },
];

function formatPrice(priceBdt?: number | null) {
  if (priceBdt == null) return '—';
  return `৳ ${priceBdt}`;
}

export default function DrugSearchPage() {
  const t = usePortalT();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');

  useEffect(() => {
    const q = params.get('q');
    if (q) setQuery(q);
  }, [params]);
  const [filter, setFilter] = useState('All');
  const [tray, setTray] = useState<TrayItem[]>([]);
  const qc = useQueryClient();

  const debouncedQuery = useDebouncedValue(query, 200);
  const { data: drugClasses = [] } = useDrugClasses();
  const { data: stats } = useDrugStats();
  const filters = ['All', ...drugClasses.slice(0, 12)];
  const { data: drugs = [], isLoading, isFetching } = useDrugs(debouncedQuery, filter);
  const { data: savedFavorites = [] } = useDrugFavorites();
  const searching = isLoading || (query !== debouncedQuery && query.length >= 2);

  const favorites = savedFavorites.length > 0 ? savedFavorites : drugs.filter((d) => d.favorite);

  const addToTray = (name: string, generic: string) => {
    if (!tray.some((t) => t.name === name)) {
      setTray((t) => [...t, { name, generic }]);
    }
  };

  const removeFromTray = (name: string) => {
    setTray((t) => t.filter((x) => x.name !== name));
  };

  const onToggleFavorite = async (drugId: string, favorite: boolean) => {
    await toggleDrugFavorite(drugId, favorite);
    await qc.invalidateQueries({ queryKey: ['drugs'] });
    await qc.invalidateQueries({ queryKey: ['drug-favorites'] });
  };

  return (
    <DoctorPortal activePage="drug" title="Drug Search" breadcrumb="Drug Search">
      <div className="drug-page-h">
        <h1>{t('drug.title', 'Drug Search')}</h1>
        <p>{t('drug.subtitle', 'Bangladesh medicine database · 21,000+ brands from medex.com.bd (Kaggle dataset)')}</p>
      </div>

      {stats && stats.globalCatalog === 0 && (
        <div className="auth-banner warn" style={{ marginBottom: 16 }}>
          Medicine database is not loaded on the server. Contact your admin or run catalog seed from Backend → Medicine catalog.
        </div>
      )}

      <label className="bigsearch">
        <Search size={20} strokeWidth={2} />
        <input
          placeholder={t('drug.searchPlaceholder', 'Search medicines — Amlodipine, Napa, Square, statin…')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
        <kbd className="kbd">/</kbd>
      </label>

      {query.length === 1 && (
        <p className="muted" style={{ margin: '8px 0 0' }}>
          {t('drug.typeToSearch', 'Type at least 2 characters to search the full catalog.')}
        </p>
      )}

      {filters.length > 1 && (
        <div className="drug-filters">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              className={`chip${filter === f ? ' active' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
      )}

      <div className="drugcols">
        <div>
          {searching ? (
            <p className="muted">{t('common.loading', 'Searching…')}</p>
          ) : drugs.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center' }}>
              <Card>
                <p className="muted">{t('drug.noMatches', 'No medicine matches your search.')}</p>
              </Card>
            </div>
          ) : (
            drugs.map((d) => (
              <Card key={d.id} className="drug-card" hover>
                <div className="drug-ico">
                  <Pill size={23} strokeWidth={2} />
                </div>
                <div className="drug-main">
                  <div className="drug-top">
                    <span className="drug-brand">{d.name}</span>
                    <span className="drug-strength">{d.strength}</span>
                    {d.drugClass && (
                      <Badge variant="mint">
                        <i className="d" />
                        {d.drugClass}
                      </Badge>
                    )}
                  </div>
                  <div className="drug-gen">
                    <b>{d.generic}</b> · {d.form}
                  </div>
                  <div className="drug-meta">
                    <div>
                      Mfr: <b>{d.manufacturer ?? '—'}</b>
                    </div>
                    <div>
                      Type: <b>{d.medicineType ?? 'allopathic'}</b>
                    </div>
                  </div>
                </div>
                <div className="drug-right">
                  <div className="drug-price">
                    {formatPrice(d.priceBdt)} <small>/ unit</small>
                  </div>
                  <button
                    type="button"
                    className={`fav-btn${d.favorite ? ' on' : ''}`}
                    aria-label="Favorite"
                    onClick={() => void onToggleFavorite(d.id, d.favorite)}
                  >
                    <Star size={17} fill={d.favorite ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    onClick={() => addToTray(d.name, `${d.generic} ${d.strength}`.trim())}
                  >
                    Add to Rx
                  </button>
                </div>
              </Card>
            ))
          )}
        </div>

        <div>
          <Card className="aside-card">
            <div className="card-h">
              <h3>Common brands</h3>
            </div>
            {frequent.map((f) => (
              <button
                key={f.name}
                type="button"
                className="recent-item"
                onClick={() => {
                  setQuery(f.name);
                  addToTray(f.name, f.generic);
                }}
              >
                <div className="avatar-init" style={{ width: 34, height: 34, background: f.bg, color: f.color, fontSize: 12 }}>
                  {f.init}
                </div>
                <div>
                  <div className="rn">{f.name}</div>
                  <div className="rg">{f.generic}</div>
                </div>
              </button>
            ))}
          </Card>

          <Card>
            <div className="card-h">
              <h3>Your favorites</h3>
              <Badge variant="yellow">{favorites.length}</Badge>
            </div>
            <div style={{ padding: favorites.length ? 0 : '14px 16px' }}>
              {favorites.length === 0 ? (
                <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                  Star a medicine to pin it here for fast prescribing.
                </p>
              ) : (
                favorites.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="recent-item"
                    onClick={() => addToTray(d.name, `${d.generic} ${d.strength}`.trim())}
                  >
                    <div>
                      <div className="rn">{d.name}</div>
                      <div className="rg">{d.generic}</div>
                    </div>
                    <span className="rx-cnt">★</span>
                  </button>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      <div className={`rx-tray${tray.length > 0 ? ' show' : ''}`}>
        <div className="rx-tray-h">
          <div className="ti">
            <Pill size={16} strokeWidth={2} />
          </div>
          <div>
            <h4>Prescription tray</h4>
            <div className="cnt">{tray.length} medicine{tray.length !== 1 ? 's' : ''}</div>
          </div>
          <button type="button" className="clr" onClick={() => setTray([])}>
            Clear
          </button>
        </div>
        <div className="rx-tray-list">
          {tray.map((item) => (
            <div key={item.name} className="tray-row">
              <div>
                <div className="tn">{item.name}</div>
                <div className="tg">{item.generic}</div>
              </div>
              <button type="button" className="trm" onClick={() => removeFromTray(item.name)} aria-label={`Remove ${item.name}`}>
                <X size={14} strokeWidth={2.5} />
              </button>
            </div>
          ))}
        </div>
        <div className="rx-tray-f">
          <Link to="/app/prescribe/new" className="btn btn-primary">
            Send to prescription →
          </Link>
        </div>
      </div>
    </DoctorPortal>
  );
}

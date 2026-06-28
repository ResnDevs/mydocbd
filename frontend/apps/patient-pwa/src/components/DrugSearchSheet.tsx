import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '@/components/Sheet';
import { patientFetch } from '@/lib/api';

type Drug = {
  id: string;
  name: string;
  generic: string;
  strength?: string;
  manufacturer?: string;
  priceBdt?: number | null;
};

interface DrugSearchSheetProps {
  open: boolean;
  onClose: () => void;
  /** Use fixed viewport modal (desktop portal) instead of bottom sheet */
  modal?: boolean;
  /** Bottom sheet pinned to viewport (standalone patient app) */
  viewport?: boolean;
}

function DrugResults({ query, loading, results, t }: {
  query: string;
  loading: boolean;
  results: Drug[];
  t: (key: string, opts?: { defaultValue?: string }) => string;
}) {
  return (
    <>
      {loading && <p className="muted" style={{ marginTop: 12 }}>Searching…</p>}
      {!loading && query.length >= 2 && results.length === 0 && (
        <p className="muted" style={{ marginTop: 12 }}>{t('drugs.noResults', { defaultValue: 'No medicines found' })}</p>
      )}
      <div style={{ marginTop: 12, maxHeight: 360, overflowY: 'auto' }}>
        {results.map((d) => (
          <div key={d.id} className="mcard" style={{ marginBottom: 8, padding: 12 }}>
            <div className="med-name">{d.name}</div>
            <div className="muted" style={{ fontSize: 12 }}>
              {d.generic}
              {d.strength ? ` · ${d.strength}` : ''}
              {d.manufacturer ? ` · ${d.manufacturer}` : ''}
            </div>
            {d.priceBdt != null && (
              <div style={{ fontSize: 12, marginTop: 4, fontWeight: 600 }}>৳ {d.priceBdt}</div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export function DrugSearchSheet({ open, onClose, modal = false, viewport = false }: DrugSearchSheetProps) {
  const { t, i18n } = useTranslation();
  const isBn = i18n.language === 'bn';
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Drug[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
      return;
    }
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setLoading(true);
      void patientFetch<Drug[]>(`/drugs?q=${encodeURIComponent(query.trim())}`)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [query, open]);

  const body = (
    <>
      <input
        className="input"
        autoFocus
        placeholder={t('drugs.searchPlaceholder', { defaultValue: 'Search brand or generic (min 2 chars)…' })}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <DrugResults query={query} loading={loading} results={results} t={t} />
    </>
  );

  if (modal) {
    if (!open) return null;
    return (
      <div
        role="presentation"
        onClick={onClose}
        style={{ position: 'fixed', inset: 0, background: 'rgba(19,18,42,.45)', zIndex: 1000, display: 'grid', placeItems: 'center', padding: 24 }}
      >
        <div
          role="dialog"
          onClick={(e) => e.stopPropagation()}
          className="pcard"
          style={{ width: 'min(520px, 100%)', maxHeight: '80vh', overflow: 'auto', padding: 24 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 className={isBn ? 'bn' : ''} style={{ margin: 0 }}>{t('quickActions.searchMedicine')}</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
          </div>
          {body}
        </div>
      </div>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('quickActions.searchMedicine')} titleBn={isBn} viewport={viewport}>
      <div className="sheet-body">{body}</div>
    </Sheet>
  );
}

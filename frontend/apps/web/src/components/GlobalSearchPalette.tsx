import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';

type SearchResult = {
  type: 'patient' | 'appointment' | 'prescription' | 'drug' | 'message';
  id: string;
  label: string;
  meta: string;
  patientId?: string;
};

type SearchResponse = {
  patients: SearchResult[];
  appointments: SearchResult[];
  prescriptions: SearchResult[];
  drugs?: SearchResult[];
  messages?: SearchResult[];
};

type Props = {
  portal: 'doctor' | 'assistant' | 'admin' | 'backend';
};

function resultPath(portal: Props['portal'], item: SearchResult) {
  if (item.type === 'patient') {
    if (portal === 'doctor') return `/app/patients/${item.id}`;
    if (portal === 'assistant') return `/desk/patients/${item.id}`;
    if (portal === 'admin') return `/admin/patients/${item.id}`;
    return `/backend/patients/${item.id}`;
  }
  if (item.type === 'prescription') {
    if (portal === 'doctor') return `/app/prescribe/${item.patientId ?? item.id}`;
    return `/backend/prescriptions`;
  }
  if (item.type === 'drug') {
    if (portal === 'doctor') return `/app/drugs?q=${encodeURIComponent(item.label)}`;
    if (portal === 'admin') return `/admin/drugs`;
    return `/backend/drugs`;
  }
  if (item.type === 'message') {
    if (portal === 'doctor') return `/app/patients/${item.patientId ?? item.id}`;
    if (portal === 'assistant') return `/desk/patients/${item.patientId ?? item.id}`;
    return `/admin/patients/${item.patientId ?? item.id}`;
  }
  if (portal === 'doctor') return '/app/appointments';
  if (portal === 'assistant') return '/desk/appointments';
  return '/backend/appointments';
}

export function GlobalSearchPalette({ portal }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setData(null);
      return;
    }
    const t = setTimeout(() => {
      setLoading(true);
      void apiFetch<SearchResponse>(`/search?q=${encodeURIComponent(q.trim())}`)
        .then(setData)
        .catch(() => setData({ patients: [], appointments: [], prescriptions: [], drugs: [], messages: [] }))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [open, q]);

  if (!open) return null;

  const groups = [
    { title: 'Patients', items: data?.patients ?? [] },
    { title: 'Appointments', items: data?.appointments ?? [] },
    { title: 'Prescriptions', items: data?.prescriptions ?? [] },
    { title: 'Medicines', items: data?.drugs ?? [] },
    { title: 'Messages', items: data?.messages ?? [] },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="modal-overlay" role="presentation" onClick={() => setOpen(false)}>
      <div className="modal" style={{ maxWidth: 560, width: '92%' }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>Search</h3>
        <input
          className="input"
          autoFocus
          placeholder="Patients, medicines, messages, appointments…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div style={{ marginTop: 12, maxHeight: 320, overflowY: 'auto' }}>
          {loading && <p className="muted">Searching…</p>}
          {!loading && q.trim().length < 2 && <p className="muted">Type at least 2 characters</p>}
          {!loading && q.trim().length >= 2 && groups.length === 0 && <p className="muted">No results</p>}
          {groups.map((g) => (
            <div key={g.title} style={{ marginBottom: 12 }}>
              <div className="muted" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', marginBottom: 6 }}>
                {g.title.toUpperCase()}
              </div>
              {g.items.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'flex-start', marginBottom: 4, textAlign: 'left' }}
                  onClick={() => {
                    navigate(resultPath(portal, item));
                    setOpen(false);
                    setQ('');
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{item.label}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{item.meta}</div>
                  </div>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

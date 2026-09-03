import { useEffect, useMemo, useState } from 'react';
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

type Command = { id: string; label: string; hint?: string; run: () => void };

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

function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function GlobalSearchPalette({ portal }: Props) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [q, setQ] = useState('');
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const go = (path: string) => {
    navigate(path);
    setOpen(false);
    setQ('');
  };

  const commands: Command[] = useMemo(() => {
    if (portal === 'doctor') {
      return [
        { id: 'dash', label: 'Go to dashboard', hint: 'G then D', run: () => go('/app/dashboard') },
        { id: 'queue', label: 'Go to live queue', hint: 'G then Q', run: () => go('/app/queue') },
        { id: 'patients', label: 'Go to patients', hint: 'G then P', run: () => go('/app/patients') },
        { id: 'appts', label: 'Go to appointments', hint: 'G then A', run: () => go('/app/appointments') },
        { id: 'rx', label: 'Walk-in prescribe', hint: 'N', run: () => go('/app/prescribe/new') },
        { id: 'drugs', label: 'Drug search', run: () => go('/app/drugs') },
        { id: 'labs', label: 'Lab orders', run: () => go('/app/labs') },
        { id: 'inventory', label: 'Clinic inventory', run: () => go('/app/inventory') },
        { id: 'analytics', label: 'Clinic analytics', run: () => go('/app/analytics') },
        {
          id: 'call-next',
          label: 'Call next in queue',
          hint: 'Shift+N',
          run: () => {
            const chamberId = localStorage.getItem('cc_chamber_id');
            if (!chamberId) {
              go('/app/queue');
              return;
            }
            void apiFetch('/queue/call-next', { method: 'POST', body: JSON.stringify({ chamberId }) })
              .then(() => go('/app/queue'))
              .catch(() => go('/app/queue'));
          },
        },
        { id: 'settings', label: 'Settings', run: () => go('/app/settings') },
      ];
    }
    if (portal === 'assistant') {
      return [
        { id: 'dash', label: 'Go to desk dashboard', hint: 'G then D', run: () => go('/desk') },
        { id: 'register', label: 'Register patient', hint: 'N', run: () => go('/desk/register') },
        { id: 'queue', label: 'Go to queue', hint: 'G then Q', run: () => go('/desk/queue') },
        { id: 'patients', label: 'Patient directory', hint: 'G then P', run: () => go('/desk/patients') },
        { id: 'appts', label: 'Appointments', hint: 'G then A', run: () => go('/desk/appointments') },
        { id: 'labs', label: 'Lab orders', run: () => go('/desk/labs') },
        { id: 'pharmacy', label: 'Pharmacy queue', run: () => go('/desk/pharmacy') },
        { id: 'vaccines', label: 'Vaccination due list', run: () => go('/desk/vaccines') },
        { id: 'billing', label: 'Desk billing', run: () => go('/desk/billing') },
      ];
    }
    if (portal === 'admin') {
      return [
        { id: 'dash', label: 'Admin dashboard', hint: 'G then D', run: () => go('/admin') },
        { id: 'patients', label: 'Patients', hint: 'G then P', run: () => go('/admin/patients') },
        { id: 'appts', label: 'Appointments', hint: 'G then A', run: () => go('/admin/appointments') },
        { id: 'queue', label: 'Live queue', hint: 'G then Q', run: () => go('/admin/queue') },
        { id: 'rx', label: 'Prescriptions', run: () => go('/admin/prescriptions') },
        { id: 'audit', label: 'Audit logs', run: () => go('/admin/audit') },
      ];
    }
    return [
      { id: 'dash', label: 'Backend dashboard', hint: 'G then D', run: () => go('/backend') },
      { id: 'users', label: 'User management', run: () => go('/backend/users') },
      { id: 'orgs', label: 'Organizations', run: () => go('/backend/organizations') },
      { id: 'premium', label: 'Premium accounts', run: () => go('/backend/premium') },
      { id: 'status', label: 'API status', run: () => go('/backend/status') },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portal]);

  useEffect(() => {
    let pendingG = false;
    let gTimer: number | undefined;

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setHelpOpen(false);
        setOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        setOpen(false);
        setHelpOpen(false);
        return;
      }
      if (isTypingTarget(e.target)) return;

      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setHelpOpen(true);
        return;
      }

      const key = e.key.toLowerCase();
      if (pendingG) {
        pendingG = false;
        window.clearTimeout(gTimer);
        e.preventDefault();
        if (portal === 'doctor') {
          if (key === 'd') go('/app/dashboard');
          else if (key === 'q') go('/app/queue');
          else if (key === 'p') go('/app/patients');
          else if (key === 'a') go('/app/appointments');
        } else if (portal === 'assistant') {
          if (key === 'd') go('/desk');
          else if (key === 'q') go('/desk/queue');
          else if (key === 'p') go('/desk/patients');
          else if (key === 'a') go('/desk/appointments');
        } else if (portal === 'admin') {
          if (key === 'd') go('/admin');
          else if (key === 'q') go('/admin/queue');
          else if (key === 'p') go('/admin/patients');
          else if (key === 'a') go('/admin/appointments');
        } else if (portal === 'backend' && key === 'd') go('/backend');
        return;
      }

      if (key === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        pendingG = true;
        gTimer = window.setTimeout(() => {
          pendingG = false;
        }, 800);
        return;
      }

      if (key === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.shiftKey && portal === 'doctor') {
          e.preventDefault();
          const chamberId = localStorage.getItem('cc_chamber_id');
          if (chamberId) {
            void apiFetch('/queue/call-next', { method: 'POST', body: JSON.stringify({ chamberId }) })
              .then(() => go('/app/queue'))
              .catch(() => go('/app/queue'));
          } else go('/app/queue');
          return;
        }
        e.preventDefault();
        if (portal === 'doctor') go('/app/prescribe/new');
        if (portal === 'assistant') go('/desk/register');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(gTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portal, navigate]);

  useEffect(() => {
    if (!open || q.trim().length < 2 || q.trim().startsWith('>')) {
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

  if (!open && !helpOpen) return null;

  if (helpOpen) {
    return (
      <div className="modal-overlay" role="presentation" onClick={() => setHelpOpen(false)}>
        <div className="modal" style={{ maxWidth: 440, width: '92%' }} onClick={(e) => e.stopPropagation()}>
          <h3 style={{ marginTop: 0 }}>Keyboard shortcuts</h3>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8 }}>
            <li>
              <kbd>⌘</kbd>/<kbd>Ctrl</kbd>+<kbd>K</kbd> — Command &amp; search
            </li>
            <li>
              <kbd>G</kbd> then <kbd>D</kbd>/<kbd>Q</kbd>/<kbd>P</kbd>/<kbd>A</kbd> — Dashboard / Queue / Patients / Appointments
            </li>
            {portal === 'doctor' && (
              <>
                <li>
                  <kbd>N</kbd> — Walk-in prescribe
                </li>
                <li>
                  <kbd>Shift</kbd>+<kbd>N</kbd> — Call next in queue
                </li>
              </>
            )}
            {portal === 'assistant' && (
              <li>
                <kbd>N</kbd> — Register patient
              </li>
            )}
            <li>
              <kbd>?</kbd> — This help
            </li>
            <li>
              <kbd>Esc</kbd> — Close
            </li>
          </ul>
          <button type="button" className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => setHelpOpen(false)}>
            Got it
          </button>
        </div>
      </div>
    );
  }

  const needle = q.trim().replace(/^>/, '').toLowerCase();
  const filteredCommands = commands.filter(
    (c) => !needle || c.label.toLowerCase().includes(needle) || (c.hint ?? '').toLowerCase().includes(needle),
  );

  const groups = [
    { title: 'Patients', items: data?.patients ?? [] },
    { title: 'Appointments', items: data?.appointments ?? [] },
    { title: 'Prescriptions', items: data?.prescriptions ?? [] },
    { title: 'Medicines', items: data?.drugs ?? [] },
    { title: 'Messages', items: data?.messages ?? [] },
  ].filter((g) => g.items.length > 0);

  const showCommands = q.trim().length < 2 || q.trim().startsWith('>') || filteredCommands.length > 0;

  return (
    <div className="modal-overlay" role="presentation" onClick={() => setOpen(false)}>
      <div className="modal" style={{ maxWidth: 560, width: '92%' }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>Search &amp; commands</h3>
        <input
          className="input"
          autoFocus
          placeholder="Search patients… or type > for commands (⌘K)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div style={{ marginTop: 12, maxHeight: 360, overflowY: 'auto' }}>
          {showCommands && filteredCommands.length > 0 && (q.trim().length < 2 || q.trim().startsWith('>') || groups.length === 0) && (
            <div style={{ marginBottom: 12 }}>
              <div className="muted" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', marginBottom: 6 }}>
                ACTIONS
              </div>
              {filteredCommands.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="btn btn-ghost"
                  style={{ width: '100%', justifyContent: 'space-between', marginBottom: 4, textAlign: 'left' }}
                  onClick={() => c.run()}
                >
                  <span style={{ fontWeight: 600 }}>{c.label}</span>
                  {c.hint && <span className="muted" style={{ fontSize: 11 }}>{c.hint}</span>}
                </button>
              ))}
            </div>
          )}
          {loading && <p className="muted">Searching…</p>}
          {!loading && q.trim().length >= 2 && !q.trim().startsWith('>') && groups.length === 0 && (
            <p className="muted">No results — try a command with &gt;</p>
          )}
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
                  onClick={() => go(resultPath(portal, item))}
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
        <p className="muted" style={{ fontSize: 11.5, marginBottom: 0 }}>
          Press <kbd>?</kbd> anytime for shortcuts
        </p>
      </div>
    </div>
  );
}

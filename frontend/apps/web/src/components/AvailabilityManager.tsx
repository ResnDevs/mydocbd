import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, useToast } from '@connected-care/ui';
import { apiFetch } from '../lib/api';

type Chamber = { id: string; name: string };
type Window = { id: string; chamberId: string; weekday: number; startTime: string; endTime: string; slotMinutes: number };
type Override = { id: string; date: string; status: string; note?: string | null };

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LEAVE_OPTS: { value: string; label: string; color: string }[] = [
  { value: 'unavailable', label: 'Unavailable', color: '#9aa0b4' },
  { value: 'on_leave', label: 'On Leave', color: '#C9852E' },
  { value: 'emergency_leave', label: 'Emergency', color: '#c0392b' },
  { value: 'holiday', label: 'Holiday', color: '#7C5CFC' },
];

type WeekRow = { enabled: boolean; start: string; end: string };

export function AvailabilityManager({ chambers }: { chambers: Chamber[] }) {
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [chamberId, setChamberId] = useState(chambers[0]?.id ?? '');
  const [slotMinutes, setSlotMinutes] = useState(20);
  const [rows, setRows] = useState<WeekRow[]>(() => WEEKDAYS.map(() => ({ enabled: false, start: '17:00', end: '21:00' })));
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [pickDate, setPickDate] = useState<string | null>(null);

  useEffect(() => { if (!chamberId && chambers[0]) setChamberId(chambers[0].id); }, [chambers, chamberId]);

  const { data: windows = [] } = useQuery({
    queryKey: ['availability', chamberId],
    queryFn: () => apiFetch<Window[]>(`/me/availability?chamberId=${encodeURIComponent(chamberId)}`),
    enabled: !!chamberId,
  });

  // Hydrate the weekly grid from saved windows (first window per weekday).
  useEffect(() => {
    const next = WEEKDAYS.map((): WeekRow => ({ enabled: false, start: '17:00', end: '21:00' }));
    for (const w of windows) {
      next[w.weekday] = { enabled: true, start: w.startTime, end: w.endTime };
    }
    setRows(next);
    if (windows[0]) setSlotMinutes(windows[0].slotMinutes);
  }, [windows]);

  const { data: overrides = [] } = useQuery({
    queryKey: ['day-overrides'],
    queryFn: () => apiFetch<Override[]>('/me/day-overrides'),
  });
  const overrideByDate = useMemo(() => new Map(overrides.map((o) => [o.date, o])), [overrides]);

  const saveWeek = useMutation({
    mutationFn: () =>
      apiFetch('/me/availability', {
        method: 'PUT',
        body: JSON.stringify({
          chamberId,
          windows: rows
            .map((r, weekday) => ({ ...r, weekday }))
            .filter((r) => r.enabled && r.start < r.end)
            .map((r) => ({ weekday: r.weekday, startTime: r.start, endTime: r.end, slotMinutes })),
        }),
      }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['availability', chamberId] }); showToast('Weekly hours saved'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  const setOverride = useMutation({
    mutationFn: (p: { date: string; status: string }) =>
      apiFetch('/me/day-overrides', { method: 'PUT', body: JSON.stringify(p) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['day-overrides'] }); setPickDate(null); showToast('Day updated'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });
  const clearOverride = useMutation({
    mutationFn: (id: string) => apiFetch(`/me/day-overrides/${id}`, { method: 'DELETE' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['day-overrides'] }); setPickDate(null); showToast('Cleared'); },
    onError: (e) => showToast(e instanceof Error ? e.message : 'Failed'),
  });

  // Build the month grid.
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [month]);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return (
    <Card>
      <div className="card-h"><h3>Availability &amp; schedule</h3></div>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* chamber + slot length */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="input" style={{ maxWidth: 260 }} value={chamberId} onChange={(e) => setChamberId(e.target.value)}>
            {chambers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
            Slot length
            <select className="input" style={{ width: 90 }} value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))}>
              {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
        </div>

        {/* weekly recurring grid */}
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Weekly consultation hours</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {rows.map((r, wd) => (
              <div key={wd} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5 }}>
                <label style={{ width: 96, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" checked={r.enabled} onChange={(e) => setRows((p) => p.map((x, i) => i === wd ? { ...x, enabled: e.target.checked } : x))} />
                  {WEEKDAYS[wd]}
                </label>
                <input type="time" className="input" style={{ width: 120 }} disabled={!r.enabled} value={r.start} onChange={(e) => setRows((p) => p.map((x, i) => i === wd ? { ...x, start: e.target.value } : x))} />
                <span className="muted">to</span>
                <input type="time" className="input" style={{ width: 120 }} disabled={!r.enabled} value={r.end} onChange={(e) => setRows((p) => p.map((x, i) => i === wd ? { ...x, end: e.target.value } : x))} />
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 12 }} disabled={!chamberId || saveWeek.isPending} onClick={() => saveWeek.mutate()}>
            Save weekly hours
          </button>
        </div>

        {/* leave / override calendar */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Mark leave &amp; holidays</div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
              <span style={{ fontSize: 13, fontWeight: 600, minWidth: 120, textAlign: 'center' }}>{month.toLocaleString('en-GB', { month: 'long', year: 'numeric' })}</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4 }}>
            {WEEKDAYS.map((w) => <div key={w} style={{ textAlign: 'center', fontSize: 11, color: 'var(--color-muted)', fontWeight: 600 }}>{w}</div>)}
            {cells.map((d) => {
              const inMonth = d.getMonth() === month.getMonth();
              const o = overrideByDate.get(iso(d));
              const color = o ? LEAVE_OPTS.find((l) => l.value === o.status)?.color ?? '#9aa0b4' : undefined;
              const isPast = d < new Date(new Date().toDateString());
              return (
                <button
                  key={iso(d)}
                  type="button"
                  disabled={isPast}
                  onClick={() => setPickDate(pickDate === iso(d) ? null : iso(d))}
                  style={{
                    aspectRatio: '1', borderRadius: 8, border: '1px solid var(--color-border)',
                    background: color ?? 'transparent', color: color ? '#fff' : inMonth ? 'inherit' : 'var(--color-muted)',
                    opacity: isPast ? 0.4 : inMonth ? 1 : 0.55, fontSize: 12, cursor: isPast ? 'default' : 'pointer',
                    outline: pickDate === iso(d) ? '2px solid var(--color-primary)' : 'none',
                  }}
                  title={o ? o.status : ''}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          {pickDate && (
            <div style={{ marginTop: 12, padding: 12, border: '1px solid var(--color-border)', borderRadius: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>{new Date(pickDate).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {LEAVE_OPTS.map((l) => (
                  <button key={l.value} type="button" className="chip" style={{ borderColor: l.color, color: l.color }} onClick={() => setOverride.mutate({ date: pickDate, status: l.value })}>
                    {l.label}
                  </button>
                ))}
                {overrideByDate.get(pickDate) && (
                  <button type="button" className="chip active" onClick={() => clearOverride.mutate(overrideByDate.get(pickDate)!.id)}>Clear (make available)</button>
                )}
              </div>
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
            {LEAVE_OPTS.map((l) => (
              <span key={l.value} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--color-muted)' }}>
                <span style={{ width: 11, height: 11, borderRadius: 3, background: l.color }} /> {l.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

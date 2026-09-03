import { useMemo, useState } from 'react';

export type WeekAppt = {
  id: string;
  time: string;
  name: string;
  status: string;
  meta?: string;
  type?: string;
};

function startOfWeek(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  x.setDate(x.getDate() + diff);
  return x;
}

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Compact Mon–Sun clinic calendar over appointment list data. */
export function WeekSchedule({
  items,
  onOpen,
}: {
  items: WeekAppt[];
  onOpen?: (id: string) => void;
}) {
  const [weekOffset, setWeekOffset] = useState(0);
  const { days, label } = useMemo(() => {
    const start = startOfWeek(new Date());
    start.setDate(start.getDate() + weekOffset * 7);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
    const end = days[6]!;
    const label = `${start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    return { days, label };
  }, [weekOffset]);

  const byDay = useMemo(() => {
    const map = new Map<string, WeekAppt[]>();
    for (const d of days) map.set(dayKey(d), []);
    for (const a of items) {
      const k = dayKey(new Date(a.time));
      if (!map.has(k)) continue;
      map.get(k)!.push(a);
    }
    for (const list of map.values()) {
      list.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
    }
    return map;
  }, [items, days]);

  const today = dayKey(new Date());

  return (
    <div className="week-schedule-wrap">
      <div className="week-schedule-toolbar">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWeekOffset((n) => n - 1)}>
          ← Prev
        </button>
        <div style={{ fontWeight: 600, fontSize: 13.5 }}>{label}</div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWeekOffset(0)} disabled={weekOffset === 0}>
          This week
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setWeekOffset((n) => n + 1)}>
          Next →
        </button>
      </div>
      <div className="week-schedule">
        {days.map((d) => {
          const key = dayKey(d);
          const list = byDay.get(key) ?? [];
          const isToday = key === today;
          return (
            <div key={key} className={`week-day${isToday ? ' today' : ''}`}>
              <div className="week-day-h">
                <span>{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                <b>{d.getDate()}</b>
              </div>
              {list.length === 0 ? (
                <div className="week-empty muted">—</div>
              ) : (
                list.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`week-slot status-${a.status}`}
                    title={`${a.name} · ${a.status}`}
                    onClick={() => onOpen?.(a.id)}
                  >
                    <span className="t">
                      {new Date(a.time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="n">{a.name}</span>
                  </button>
                ))
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

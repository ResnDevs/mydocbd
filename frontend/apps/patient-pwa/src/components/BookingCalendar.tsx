import { useEffect, useMemo, useState } from 'react';
import { patientFetch } from '@/lib/api';

type Slot = { startsAt: string; endsAt: string; booked: boolean };
type Day = { date: string; weekday: number; status: string; slots: Slot[]; freeCount: number; totalCount: number };

const STATUS_LABEL: Record<string, string> = {
  available: 'Available',
  limited: 'Limited slots',
  fully_booked: 'Fully booked',
  unavailable: 'Unavailable',
  on_leave: 'On leave',
  emergency_leave: 'Emergency leave',
  holiday: 'Holiday',
};
const STATUS_COLOR: Record<string, string> = {
  available: '#2e7d52',
  limited: '#C9852E',
  fully_booked: '#9aa0b4',
  unavailable: '#9aa0b4',
  on_leave: '#c0392b',
  emergency_leave: '#c0392b',
  holiday: '#7C5CFC',
};

export function BookingCalendar({
  doctorId,
  chamberId,
  selected,
  onSelect,
}: {
  doctorId: string;
  chamberId?: string;
  selected: Slot | null;
  onSelect: (s: Slot | null) => void;
}) {
  const [days, setDays] = useState<Day[]>([]);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!doctorId) return;
    setLoading(true);
    const qs = chamberId ? `&chamberId=${encodeURIComponent(chamberId)}` : '';
    void patientFetch<Day[]>(`/doctors/${encodeURIComponent(doctorId)}/availability?${qs}`)
      .then((d) => {
        setDays(d);
        const firstBookable = d.find((x) => x.slots.some((s) => !s.booked));
        setActiveDate(firstBookable?.date ?? null);
        onSelect(null);
      })
      .catch(() => setDays([]))
      .finally(() => setLoading(false));
  }, [doctorId, chamberId]);

  const bookableDays = useMemo(() => days.filter((d) => d.totalCount > 0 || ['on_leave', 'emergency_leave', 'holiday'].includes(d.status)), [days]);
  const activeDay = days.find((d) => d.date === activeDate);

  if (loading) return <p className="muted" style={{ fontSize: 13 }}>Loading availability…</p>;
  if (days.every((d) => d.totalCount === 0)) {
    return <p className="muted" style={{ fontSize: 13 }}>This doctor hasn’t published a schedule yet — your request will be sent for the clinic to confirm.</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* day strip */}
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
        {bookableDays.slice(0, 21).map((d) => {
          const color = STATUS_COLOR[d.status];
          const disabled = d.freeCount === 0;
          const dt = new Date(d.date);
          const active = d.date === activeDate;
          return (
            <button
              key={d.date}
              type="button"
              disabled={disabled}
              onClick={() => { setActiveDate(d.date); onSelect(null); }}
              style={{
                minWidth: 64, padding: '8px 6px', borderRadius: 10, border: `1px solid ${active ? 'var(--color-primary)' : 'var(--color-border)'}`,
                background: active ? 'var(--tint-primary, #eef2ff)' : 'transparent', opacity: disabled ? 0.5 : 1,
                cursor: disabled ? 'default' : 'pointer', textAlign: 'center', flexShrink: 0,
              }}
              title={STATUS_LABEL[d.status]}
            >
              <div style={{ fontSize: 11, color: 'var(--color-muted)' }}>{dt.toLocaleDateString('en-GB', { weekday: 'short' })}</div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{dt.getDate()}</div>
              <div style={{ fontSize: 9.5, fontWeight: 600, color }}>{d.status === 'available' ? `${d.freeCount} free` : STATUS_LABEL[d.status]}</div>
            </button>
          );
        })}
      </div>

      {/* slots for active day */}
      {activeDay && activeDay.slots.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {activeDay.slots.map((s) => (
            <button
              key={s.startsAt}
              type="button"
              disabled={s.booked}
              className={`chip${selected?.startsAt === s.startsAt ? ' active' : ''}`}
              style={{ opacity: s.booked ? 0.4 : 1 }}
              onClick={() => onSelect(s)}
            >
              {new Date(s.startsAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            </button>
          ))}
        </div>
      ) : activeDay ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>{STATUS_LABEL[activeDay.status] ?? 'No slots'} on this day.</p>
          {(activeDay.status === 'fully_booked' || activeDay.freeCount === 0) && (
            <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
              Fully booked — you can join the waitlist from the confirm button below.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

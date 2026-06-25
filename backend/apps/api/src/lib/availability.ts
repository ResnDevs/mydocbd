import { prisma } from '@connected-care/db';

export type DayStatus =
  | 'available'
  | 'limited'
  | 'fully_booked'
  | 'unavailable'
  | 'on_leave'
  | 'emergency_leave'
  | 'holiday';

export interface DaySlot {
  startsAt: string;
  endsAt: string;
  booked: boolean;
}

export interface DayAvailability {
  date: string; // YYYY-MM-DD
  weekday: number;
  status: DayStatus;
  note?: string | null;
  slots: DaySlot[];
  freeCount: number;
  totalCount: number;
}

const LEAVE_STATUSES = new Set(['unavailable', 'on_leave', 'emergency_leave', 'holiday']);

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function atTime(date: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(date);
  d.setHours(h, m, 0, 0);
  return d;
}

function expandWindow(
  date: Date,
  startTime: string,
  endTime: string,
  slotMinutes: number,
): { startsAt: Date; endsAt: Date }[] {
  const out: { startsAt: Date; endsAt: Date }[] = [];
  const end = atTime(date, endTime);
  let cur = atTime(date, startTime);
  const step = Math.max(5, slotMinutes) * 60000;
  while (cur.getTime() + step <= end.getTime() + 1) {
    out.push({ startsAt: new Date(cur), endsAt: new Date(cur.getTime() + step) });
    cur = new Date(cur.getTime() + step);
  }
  return out;
}

/**
 * Compute per-day availability for a doctor (optionally scoped to one chamber)
 * across a date range, merging recurring windows, date overrides and existing bookings.
 */
export async function computeAvailability(opts: {
  doctorId: string;
  chamberId?: string;
  from: Date;
  to: Date;
}): Promise<DayAvailability[]> {
  const { doctorId } = opts;
  const from = new Date(opts.from);
  from.setHours(0, 0, 0, 0);
  const to = new Date(opts.to);
  to.setHours(23, 59, 59, 999);

  const [availabilities, overrides, bookedSlots, appts] = await Promise.all([
    prisma.doctorAvailability.findMany({
      where: { doctorId, active: true, ...(opts.chamberId ? { chamberId: opts.chamberId } : {}) },
    }),
    prisma.doctorDayOverride.findMany({
      where: { doctorId, date: { gte: from, lte: to } },
    }),
    prisma.appointmentSlot.findMany({
      where: { doctorId, booked: true, startsAt: { gte: from, lte: to }, ...(opts.chamberId ? { chamberId: opts.chamberId } : {}) },
      select: { startsAt: true },
    }),
    prisma.appointment.findMany({
      where: {
        doctorId,
        slotAt: { gte: from, lte: to },
        status: { not: 'cancelled' },
        ...(opts.chamberId ? { chamberId: opts.chamberId } : {}),
      },
      select: { slotAt: true },
    }),
  ]);

  const bookedSet = new Set<number>([
    ...bookedSlots.map((s) => s.startsAt.getTime()),
    ...appts.map((a) => a.slotAt.getTime()),
  ]);

  const days: DayAvailability[] = [];
  for (let d = new Date(from); d <= to; d = new Date(d.getTime() + 86400000)) {
    const dateStr = ymd(d);
    const weekday = d.getDay();
    const override = overrides.find((o) => ymd(o.date) === dateStr);

    if (override && LEAVE_STATUSES.has(override.status)) {
      days.push({ date: dateStr, weekday, status: override.status as DayStatus, note: override.note, slots: [], freeCount: 0, totalCount: 0 });
      continue;
    }

    const windows =
      override?.status === 'special' && override.startTime && override.endTime
        ? [{ startTime: override.startTime, endTime: override.endTime, slotMinutes: override.slotMinutes ?? 20 }]
        : availabilities.filter((a) => a.weekday === weekday).map((a) => ({ startTime: a.startTime, endTime: a.endTime, slotMinutes: a.slotMinutes }));

    if (windows.length === 0) {
      days.push({ date: dateStr, weekday, status: 'unavailable', note: override?.note ?? null, slots: [], freeCount: 0, totalCount: 0 });
      continue;
    }

    const raw = windows.flatMap((w) => expandWindow(d, w.startTime, w.endTime, w.slotMinutes));
    const now = Date.now();
    const slots: DaySlot[] = raw
      .filter((s) => s.startsAt.getTime() > now) // hide past slots
      .map((s) => ({ startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString(), booked: bookedSet.has(s.startsAt.getTime()) }));

    const total = slots.length;
    const free = slots.filter((s) => !s.booked).length;
    let status: DayStatus;
    if (total === 0) status = 'unavailable';
    else if (free === 0) status = 'fully_booked';
    else if (free <= Math.max(1, Math.ceil(total * 0.34))) status = 'limited';
    else status = 'available';

    days.push({ date: dateStr, weekday, status, note: override?.note ?? null, slots, freeCount: free, totalCount: total });
  }
  return days;
}

/** Validate a requested time is genuinely bookable (within a window, not overridden, not past). */
export async function isTimeBookable(opts: {
  doctorId: string;
  chamberId: string;
  startsAt: Date;
}): Promise<boolean> {
  const day = await computeAvailability({
    doctorId: opts.doctorId,
    chamberId: opts.chamberId,
    from: opts.startsAt,
    to: opts.startsAt,
  });
  const target = opts.startsAt.getTime();
  return day.some((d) => d.slots.some((s) => new Date(s.startsAt).getTime() === target && !s.booked));
}

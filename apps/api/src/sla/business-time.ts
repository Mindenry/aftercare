/**
 * Business-time arithmetic for SLA due dates.
 *
 * The calendar stores a timezone, workdays (0 = Sunday), a local working
 * window and holiday dates. All stored instants stay UTC; conversion happens
 * here. Asia/Bangkok has no DST, but the offset is resolved per date through
 * Intl so other IANA zones still land on the right wall clock.
 */

export interface BusinessCalendar {
  timezone: string;
  workdays: number[];
  startTime: string;
  endTime: string;
}

const DAY_MS = 24 * 3600 * 1000;

function parts(date: Date, timezone: string): { y: number; m: number; d: number; h: number; min: number; s: number; dow: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
  });
  const values: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) values[part.type] = part.value;
  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    y: Number(values.year),
    m: Number(values.month),
    d: Number(values.day),
    h: Number(values.hour === '24' ? '0' : values.hour),
    min: Number(values.minute),
    s: Number(values.second),
    dow: weekdays[values.weekday ?? 'Sun'] ?? 0,
  };
}

function offsetMs(date: Date, timezone: string): number {
  const local = parts(date, timezone);
  const asUtc = Date.UTC(local.y, local.m - 1, local.d, local.h, local.min, local.s);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

function localToUtc(
  y: number,
  m: number,
  d: number,
  h: number,
  min: number,
  timezone: string,
): Date {
  const guess = Date.UTC(y, m - 1, d, h, min, 0);
  const offset = offsetMs(new Date(guess), timezone);
  return new Date(guess - offset);
}

function parseTime(value: string): { h: number; min: number } {
  const [h, min] = value.split(':').map(Number);
  return { h: h ?? 0, min: min ?? 0 };
}

function dateKey(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function isWorkingDay(calendar: BusinessCalendar, y: number, m: number, d: number, dow: number, holidays: Set<string>): boolean {
  return calendar.workdays.includes(dow) && !holidays.has(dateKey(y, m, d));
}

/** Adds business minutes and returns the UTC instant. */
export function addBusinessMinutes(
  start: Date,
  minutes: number,
  calendar: BusinessCalendar,
  holidays: Set<string>,
): Date {
  if (minutes <= 0) return new Date(start);
  const workStart = parseTime(calendar.startTime);
  const workEnd = parseTime(calendar.endTime);
  let cursor = new Date(start);
  let remaining = minutes;

  for (let guard = 0; guard < 4000 && remaining > 0; guard += 1) {
    const local = parts(cursor, calendar.timezone);
    if (isWorkingDay(calendar, local.y, local.m, local.d, local.dow, holidays)) {
      const dayStart = localToUtc(local.y, local.m, local.d, workStart.h, workStart.min, calendar.timezone);
      const dayEnd = localToUtc(local.y, local.m, local.d, workEnd.h, workEnd.min, calendar.timezone);
      const from = cursor.getTime() > dayStart.getTime() ? cursor : dayStart;
      if (dayEnd.getTime() > from.getTime()) {
        const available = (dayEnd.getTime() - from.getTime()) / 60000;
        if (remaining <= available) {
          return new Date(from.getTime() + remaining * 60000);
        }
        remaining -= available;
      }
    }
    const next = localToUtc(local.y, local.m, local.d, 0, 0, calendar.timezone);
    cursor = new Date(next.getTime() + DAY_MS);
  }
  // Calendar with no usable working time: fail open on wall clock rather than
  // hanging the request. The policy validator rejects empty workdays.
  return new Date(start.getTime() + minutes * 60000);
}

/** Business minutes consumed between two instants (used for AT_RISK). */
export function businessMinutesBetween(
  start: Date,
  end: Date,
  calendar: BusinessCalendar,
  holidays: Set<string>,
): number {
  if (end.getTime() <= start.getTime()) return 0;
  const workStart = parseTime(calendar.startTime);
  const workEnd = parseTime(calendar.endTime);
  let cursor = new Date(start);
  let total = 0;

  for (let guard = 0; guard < 4000 && cursor.getTime() < end.getTime(); guard += 1) {
    const local = parts(cursor, calendar.timezone);
    if (isWorkingDay(calendar, local.y, local.m, local.d, local.dow, holidays)) {
      const dayStart = localToUtc(local.y, local.m, local.d, workStart.h, workStart.min, calendar.timezone);
      const dayEnd = localToUtc(local.y, local.m, local.d, workEnd.h, workEnd.min, calendar.timezone);
      const from = cursor.getTime() > dayStart.getTime() ? cursor : dayStart;
      const to = end.getTime() < dayEnd.getTime() ? end : dayEnd;
      if (to.getTime() > from.getTime()) total += (to.getTime() - from.getTime()) / 60000;
    }
    const next = localToUtc(local.y, local.m, local.d, 0, 0, calendar.timezone);
    cursor = new Date(next.getTime() + DAY_MS);
  }
  return total;
}

/**
 * Dates in the domain are calendar dates ("YYYY-MM-DD") in the user's own
 * time zone. We never use toISOString() for a local date.
 */
export type ISODate = string;

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Parse "YYYY-MM-DD" as a local date at noon (noon avoids DST edge cases). */
export function fromISODate(s: ISODate): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

export function addDays(date: ISODate, n: number): ISODate {
  const d = fromISODate(date);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((fromISODate(b).getTime() - fromISODate(a).getTime()) / 86_400_000);
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** Today in a given IANA time zone, as YYYY-MM-DD. */
export function todayIn(timeZone = "Asia/Kolkata", now = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/**
 * A pay cycle runs from payday (inclusive) to the next payday (exclusive).
 * paydayOfMonth: 1-31; 31 means "last day of month". A payday beyond the
 * month's length is clamped to its last day.
 */
export interface PayCycle {
  start: ISODate;
  /** Exclusive end: the next payday. */
  end: ISODate;
  days: number;
}

function paydayIn(year: number, monthIndex: number, paydayOfMonth: number): Date {
  const dim = daysInMonth(year, monthIndex);
  return new Date(year, monthIndex, Math.min(paydayOfMonth, dim), 12);
}

export function payCycleFor(date: ISODate, paydayOfMonth: number): PayCycle {
  const d = fromISODate(date);
  let y = d.getFullYear();
  let m = d.getMonth();
  let start = paydayIn(y, m, paydayOfMonth);
  if (d < start) {
    m -= 1;
    if (m < 0) { m = 11; y -= 1; }
    start = paydayIn(y, m, paydayOfMonth);
  }
  let ny = start.getFullYear();
  let nm = start.getMonth() + 1;
  if (nm > 11) { nm = 0; ny += 1; }
  const end = paydayIn(ny, nm, paydayOfMonth);
  const s = toISODate(start);
  const e = toISODate(end);
  return { start: s, end: e, days: daysBetween(s, e) };
}

export function previousPayCycle(cycle: PayCycle, paydayOfMonth: number): PayCycle {
  return payCycleFor(addDays(cycle.start, -1), paydayOfMonth);
}

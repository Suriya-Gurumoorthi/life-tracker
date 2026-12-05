import { formatMoney, fromISODate, type ISODate } from "@life/core";

export const money = (minor: number, opts?: Parameters<typeof formatMoney>[2]) => formatMoney(minor, "INR", opts);
export const moneyCompact = (minor: number) => formatMoney(minor, "INR", { compact: true });

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const dayYearFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" });
const weekdayShort = new Intl.DateTimeFormat("en-IN", { weekday: "short" });

export function shortDate(d: ISODate, today?: ISODate): string {
  const dt = fromISODate(d);
  if (today && d.slice(0, 4) !== today.slice(0, 4)) return dayYearFmt.format(dt);
  return dayFmt.format(dt);
}

export function longDate(d: ISODate): string {
  return weekdayFmt.format(fromISODate(d));
}

export function weekday(d: ISODate): string {
  return weekdayShort.format(fromISODate(d));
}

/** "Today", "Yesterday", "Tomorrow", "in 3 days", or a date. */
export function relativeDay(d: ISODate, today: ISODate): string {
  const diff = Math.round((fromISODate(d).getTime() - fromISODate(today).getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === -1) return "Yesterday";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  if (diff < -1 && diff > -7) return weekdayFmt.format(fromISODate(d)).split(",")[0] ?? shortDate(d, today);
  return shortDate(d, today);
}

export function percent(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

/** Parse a rupee input like "1,200.50" or "2.4k" into paise; null when invalid. */
export function parseRupees(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/[₹,\s]/g, "");
  const m = s.match(/^(\d+(?:\.\d{0,2})?)(k|l)?$/);
  if (!m || !m[1]) return null;
  const mult = m[2] === "k" ? 1000 : m[2] === "l" ? 100000 : 1;
  return Math.round(Number(m[1]) * mult * 100);
}

export function rupeesInput(minor: number): string {
  const v = Math.abs(minor) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

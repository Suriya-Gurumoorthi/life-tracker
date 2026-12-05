/**
 * Finds recurring charges (subscriptions, rent, EMIs, salary) from history.
 * Pure function: give it transactions, get candidate series back.
 */
import { addDays, daysBetween, fromISODate, toISODate, type ISODate } from "../dates";

export type Cadence = "weekly" | "monthly" | "quarterly" | "yearly";

export const CADENCE_DAYS: Record<Cadence, number> = { weekly: 7, monthly: 30, quarterly: 91, yearly: 365 };

const CADENCE_WINDOWS: Array<[Cadence, number, number]> = [
  ["weekly", 6, 8],
  ["monthly", 26, 35],
  ["quarterly", 84, 98],
  ["yearly", 350, 380],
];

export interface RecurringInput {
  merchantKey: string;
  merchantName: string;
  date: ISODate;
  /** Signed: negative for money out. */
  amountMinor: number;
  categoryId?: string | null;
  accountId?: string | null;
}

export interface RecurringCandidate {
  merchantKey: string;
  merchantName: string;
  cadence: Cadence;
  /** Typical (median) amount, signed. */
  amountMinor: number;
  /** True when amounts vary more than 10% (utility bills, cards). */
  variable: boolean;
  lastDate: ISODate;
  nextDue: ISODate;
  occurrences: number;
  confidence: number;
  categoryId: string | null;
  accountId: string | null;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
}

export function detectRecurring(items: RecurringInput[], today: ISODate): RecurringCandidate[] {
  const groups = new Map<string, RecurringInput[]>();
  for (const it of items) {
    const sign = it.amountMinor < 0 ? "out" : "in";
    const k = `${it.merchantKey}|${sign}`;
    const g = groups.get(k);
    if (g) g.push(it); else groups.set(k, [it]);
  }

  const out: RecurringCandidate[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.date.localeCompare(b.date));
    // Collapse same-day duplicates (two orders on one day are not a cadence).
    const dates: ISODate[] = [];
    const amounts: number[] = [];
    for (const it of list) {
      if (dates[dates.length - 1] === it.date) continue;
      dates.push(it.date);
      amounts.push(it.amountMinor);
    }
    if (dates.length < 2) continue;
    const gaps = dates.slice(1).map((d, i) => daysBetween(dates[i]!, d));
    const g = median(gaps);
    const win = CADENCE_WINDOWS.find(([, lo, hi]) => g >= lo && g <= hi);
    if (!win) continue;
    const [cadence, lo, hi] = win;
    const fit = gaps.filter((x) => x >= lo && x <= hi).length / gaps.length;
    if (fit < 0.75) continue;
    if (cadence === "weekly" && dates.length < 4) continue;

    const amt = median(amounts);
    const maxDev = Math.max(...amounts.map((a) => Math.abs(a - amt))) / Math.max(1, Math.abs(amt));
    if (maxDev > 0.6) continue; // too irregular to call it one series

    const last = dates[dates.length - 1]!;
    let next = step(last, cadence, g);
    // If the next due date already passed by more than a cadence, the series has likely stopped.
    if (daysBetween(next, today) > CADENCE_DAYS[cadence]) continue;
    while (next < today && daysBetween(next, today) > 3) next = step(next, cadence, g);

    const confidence = Math.min(1, 0.4 + 0.15 * dates.length + 0.3 * fit - (maxDev > 0.1 ? 0.15 : 0));
    const lastItem = list[list.length - 1]!;
    out.push({
      merchantKey: lastItem.merchantKey,
      merchantName: lastItem.merchantName,
      cadence,
      amountMinor: amt,
      variable: maxDev > 0.1,
      lastDate: last,
      nextDue: next,
      occurrences: dates.length,
      confidence: Math.round(confidence * 100) / 100,
      categoryId: lastItem.categoryId ?? null,
      accountId: lastItem.accountId ?? null,
    });
  }
  return out.sort((a, b) => a.nextDue.localeCompare(b.nextDue));
}

/** Advance one period. Monthly and longer cadences keep the same day of month. */
function step(date: ISODate, cadence: Cadence, gapDays: number): ISODate {
  if (cadence === "weekly") return addDays(date, Math.round(gapDays));
  const months = cadence === "monthly" ? 1 : cadence === "quarterly" ? 3 : 12;
  const d = fromISODate(date);
  const day = d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + months, 1, 12);
  const dim = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, dim));
  return toISODate(t);
}

/** Monthly-equivalent cost of a series (absolute, minor units). */
export function monthlyEquivalent(amountMinor: number, cadence: Cadence): number {
  const a = Math.abs(amountMinor);
  return cadence === "weekly" ? Math.round((a * 52) / 12) : cadence === "monthly" ? a : cadence === "quarterly" ? Math.round(a / 3) : Math.round(a / 12);
}

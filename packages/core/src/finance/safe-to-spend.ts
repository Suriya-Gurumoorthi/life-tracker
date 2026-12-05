/**
 * "Safe to spend today": what you can spend today and still cover every
 * known commitment until the next payday.
 *
 *   available  = liquid balance − bills due before payday − card dues − goal set-asides − buffer
 *   daily      = (available + already spent today) / days left including today
 *   safeToday  = daily − spent today
 */
import { daysBetween, type ISODate } from "../dates";

export interface UpcomingCommitment {
  label: string;
  amountMinor: number; // positive = money that will leave
  dueDate: ISODate;
  kind: "bill" | "subscription" | "card" | "goal" | "emi";
}

export interface SafeToSpendInput {
  today: ISODate;
  cycleEnd: ISODate; // exclusive (next payday)
  liquidBalanceMinor: number; // bank + cash + wallets
  creditCardOutstandingMinor: number; // positive = owed
  commitments: UpcomingCommitment[];
  goalSetAsideMinor: number;
  bufferMinor: number;
  spentTodayMinor: number; // positive
}

export interface SafeToSpendResult {
  safeTodayMinor: number;
  dailyAllowanceMinor: number;
  availableMinor: number;
  daysLeft: number;
  reservedMinor: number;
  breakdown: { liquid: number; bills: number; cards: number; goals: number; buffer: number };
  status: "healthy" | "tight" | "over";
}

export function computeSafeToSpend(i: SafeToSpendInput): SafeToSpendResult {
  const daysLeft = Math.max(1, daysBetween(i.today, i.cycleEnd));
  const bills = i.commitments
    .filter((c) => c.dueDate >= i.today && c.dueDate < i.cycleEnd && c.kind !== "card")
    .reduce((s, c) => s + Math.max(0, c.amountMinor), 0);
  const cards = Math.max(0, i.creditCardOutstandingMinor);
  const reserved = bills + cards + Math.max(0, i.goalSetAsideMinor) + Math.max(0, i.bufferMinor);
  const available = i.liquidBalanceMinor - reserved;
  // Whole rupees: nobody budgets in paise.
  const daily = Math.floor((available + i.spentTodayMinor) / daysLeft / 100) * 100;
  const safeToday = daily - i.spentTodayMinor;
  const status = available <= 0 || safeToday < 0 ? "over" : daily < 0.5 * ((i.liquidBalanceMinor / daysLeft) || 1) ? "tight" : "healthy";
  return {
    safeTodayMinor: safeToday,
    dailyAllowanceMinor: daily,
    availableMinor: available,
    daysLeft,
    reservedMinor: reserved,
    breakdown: { liquid: i.liquidBalanceMinor, bills, cards, goals: Math.max(0, i.goalSetAsideMinor), buffer: Math.max(0, i.bufferMinor) },
    status,
  };
}

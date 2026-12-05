import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { addDays, daysBetween, fromISODate, payCycleFor, previousPayCycle, toISODate } from "@life/core";
import { computeSafeToSpend, LIQUID_KINDS, type DailyPoint, type OverviewDTO, type UpcomingItem } from "@life/core/finance";
import { db, schema } from "../../lib/db";
import { userClock } from "../../lib/settings";
import { listAccounts } from "./accounts";
import { listCategories } from "./categories";
import { goalSetAside } from "./goals";
import { spendByCategory, spendByDay, totalIncome, totalSpend } from "./spending";
import { toTxnDTO } from "./transactions";

const T = schema.finTransaction;
const R = schema.finRecurring;

function cumulative(start: string, days: number, byDay: Map<string, number>, upTo?: string): DailyPoint[] {
  const out: DailyPoint[] = [];
  let run = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i);
    if (upTo && d > upTo) break;
    const v = byDay.get(d) ?? 0;
    run += v;
    out.push({ date: d, spentMinor: v, cumulativeMinor: run });
  }
  return out;
}

/** Next date a day-of-month falls on, on or after `from`. */
function nextDayOfMonth(from: string, day: number): string {
  const d = fromISODate(from);
  for (let i = 0; i < 2; i++) {
    const dim = new Date(d.getFullYear(), d.getMonth() + i + 1, 0).getDate();
    const cand = toISODate(new Date(d.getFullYear(), d.getMonth() + i, Math.min(day, dim), 12));
    if (cand >= from) return cand;
  }
  return from;
}

export async function getOverview(userId: string): Promise<OverviewDTO> {
  const { settings, today, cycle } = await userClock(userId);
  const prev = previousPayCycle(cycle, settings.paydayOfMonth);
  const dayIndex = daysBetween(cycle.start, today) + 1;
  const accounts = await listAccounts(userId);
  const categories = await listCategories(userId);

  // Balances
  const liquid = accounts.filter((a) => (LIQUID_KINDS as readonly string[]).includes(a.kind)).reduce((s, a) => s + a.balanceMinor, 0);
  const cardOutstanding = accounts.filter((a) => a.kind === "credit_card").reduce((s, a) => s + Math.max(0, -a.balanceMinor), 0);
  const assets = accounts.filter((a) => a.balanceMinor > 0).reduce((s, a) => s + a.balanceMinor, 0);
  const liabilities = accounts.filter((a) => a.balanceMinor < 0).reduce((s, a) => s - a.balanceMinor, 0);

  // Spending
  const tomorrow = addDays(today, 1);
  const [cycleSpend, cycleIncome, prevByDay, curByDay, curCats, prevCats] = await Promise.all([
    totalSpend(userId, cycle.start, tomorrow),
    totalIncome(userId, cycle.start, tomorrow),
    spendByDay(userId, prev.start, prev.end),
    spendByDay(userId, cycle.start, tomorrow),
    spendByCategory(userId, cycle.start, tomorrow),
    spendByCategory(userId, prev.start, addDays(prev.start, dayIndex)),
  ]);
  const pace = { current: cumulative(cycle.start, cycle.days, curByDay, today), previous: cumulative(prev.start, prev.days, prevByDay) };
  const previousCycleSpendToDate = pace.previous[Math.min(dayIndex, pace.previous.length) - 1]?.cumulativeMinor ?? 0;
  const spentToday = curByDay.get(today) ?? 0;

  // Budgets by category for the breakdown
  const budgets = await db.select().from(schema.finBudget).where(eq(schema.finBudget.userId, userId));
  const catIds = new Set<string | null>([...curCats.keys(), ...budgets.map((b) => b.categoryId).filter(Boolean) as string[]]);
  const catSpend = [...catIds]
    .map((id) => {
      const c = categories.find((x) => x.id === id);
      return {
        categoryId: id,
        name: c?.name ?? "Uncategorised",
        group: c?.group ?? "Other",
        icon: c?.icon ?? "circle-help",
        spentMinor: curCats.get(id) ?? 0,
        previousMinor: prevCats.get(id) ?? 0,
        budgetMinor: budgets.find((b) => b.categoryId === id)?.amountMinor ?? null,
      };
    })
    .filter((c) => c.spentMinor > 0 || c.budgetMinor)
    .sort((a, b) => b.spentMinor - a.spentMinor);

  // Upcoming: recurring series and credit-card dues until the next payday
  const series = await db.select().from(R).where(and(eq(R.userId, userId), inArray(R.status, ["active", "suggested"])));
  const upcoming: UpcomingItem[] = [];
  for (const s of series) {
    if (s.nextDue < today || s.nextDue >= addDays(cycle.end, 7)) continue;
    const cat = categories.find((c) => c.id === s.categoryId);
    upcoming.push({
      id: s.id,
      label: s.merchantName,
      amountMinor: s.amountMinor,
      dueDate: s.nextDue,
      kind: s.direction === "in" ? "income" : cat?.slug === "emi" ? "emi" : cat?.slug === "subscriptions" ? "subscription" : "bill",
    });
  }
  for (const a of accounts) {
    if (a.kind !== "credit_card" || !a.dueDay || a.balanceMinor >= 0) continue;
    upcoming.push({ id: `card-${a.id}`, label: `${a.name} bill`, amountMinor: a.balanceMinor, dueDate: nextDayOfMonth(today, a.dueDay), kind: "card" });
  }
  upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const goalsReserve = await goalSetAside(userId, cycle.start);
  const sts = computeSafeToSpend({
    today,
    cycleEnd: cycle.end,
    liquidBalanceMinor: liquid,
    creditCardOutstandingMinor: cardOutstanding,
    commitments: upcoming.filter((u) => u.kind !== "income" && u.kind !== "card").map((u) => ({ label: u.label, amountMinor: -u.amountMinor, dueDate: u.dueDate, kind: u.kind === "emi" ? "emi" : u.kind === "subscription" ? "subscription" : "bill" })),
    goalSetAsideMinor: goalsReserve,
    bufferMinor: settings.bufferMinor,
    spentTodayMinor: spentToday,
  });

  const recent = await db.select().from(T).where(and(eq(T.userId, userId), isNull(T.deletedAt))).orderBy(desc(T.date), desc(T.createdAt)).limit(8);
  const heatFrom = addDays(today, -7 * 26 - fromISODate(today).getDay());
  const heatByDay = await spendByDay(userId, heatFrom, tomorrow);
  const heatmap = [];
  for (let d = heatFrom; d <= today; d = addDays(d, 1)) heatmap.push({ date: d, spentMinor: heatByDay.get(d) ?? 0 });

  const uncategorisedId = categories.find((c) => c.slug === "uncategorised")?.id;
  const [review] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(T)
    .where(and(eq(T.userId, userId), isNull(T.deletedAt), isNull(T.transferGroupId), or(eq(T.needsReview, true), isNull(T.categoryId), uncategorisedId ? eq(T.categoryId, uncategorisedId) : undefined)));

  return {
    today,
    cycle: { start: cycle.start, end: cycle.end, days: cycle.days, dayIndex },
    safeToSpend: { ...sts, spentTodayMinor: spentToday },
    netWorthMinor: assets - liabilities,
    assetsMinor: assets,
    liabilitiesMinor: liabilities,
    cycleIncomeMinor: cycleIncome,
    cycleSpendMinor: cycleSpend,
    previousCycleSpendToDateMinor: previousCycleSpendToDate,
    pace,
    categories: catSpend,
    upcoming,
    recent: recent.map(toTxnDTO),
    heatmap,
    needsReviewCount: review?.n ?? 0,
  };
}

export { payCycleFor };

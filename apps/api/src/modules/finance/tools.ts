/**
 * Tools the assistant may call. They read the ledger through the same
 * services as the UI, so the assistant's numbers always match the screens.
 */
import { and, desc, eq, gte, ilike, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { defineTool } from "@life/ai";
import { addDays, formatMoney, previousPayCycle } from "@life/core";
import { db, schema } from "../../lib/db";
import { userClock } from "../../lib/settings";
import type { ToolContext } from "../types";
import { listAccounts } from "./accounts";
import { listCategories } from "./categories";
import { listGoals } from "./goals";
import { getOverview } from "./overview";
import { listRecurring } from "./recurring";
import { spendByCategory, totalIncome, totalSpend } from "./spending";

const period = z.object({
  period: z.enum(["this_cycle", "last_cycle", "this_month", "last_month", "last_30_days", "last_90_days", "this_year", "custom"]).describe("Time window. A cycle runs payday to payday."),
  from: z.string().optional().describe("YYYY-MM-DD, only for custom"),
  to: z.string().optional().describe("YYYY-MM-DD inclusive, only for custom"),
});

async function resolvePeriod(userId: string, p: z.infer<typeof period>): Promise<{ from: string; toExclusive: string; label: string }> {
  const { today, cycle, settings } = await userClock(userId);
  const tomorrow = addDays(today, 1);
  const [y, m] = today.split("-").map(Number) as [number, number];
  const monthStart = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}-01`;
  switch (p.period) {
    case "this_cycle": return { from: cycle.start, toExclusive: tomorrow, label: `this pay cycle (${cycle.start} to today)` };
    case "last_cycle": { const pc = previousPayCycle(cycle, settings.paydayOfMonth); return { from: pc.start, toExclusive: pc.end, label: `last pay cycle (${pc.start} to ${addDays(pc.end, -1)})` }; }
    case "this_month": return { from: monthStart(y, m), toExclusive: tomorrow, label: "this month" };
    case "last_month": { const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1; return { from: monthStart(py, pm), toExclusive: monthStart(y, m), label: "last month" }; }
    case "last_30_days": return { from: addDays(today, -29), toExclusive: tomorrow, label: "the last 30 days" };
    case "last_90_days": return { from: addDays(today, -89), toExclusive: tomorrow, label: "the last 90 days" };
    case "this_year": return { from: `${y}-01-01`, toExclusive: tomorrow, label: `${y} so far` };
    case "custom": return { from: p.from ?? addDays(today, -29), toExclusive: p.to ? addDays(p.to, 1) : tomorrow, label: `${p.from} to ${p.to ?? "today"}` };
  }
}

const inr = (v: number) => formatMoney(v);

export const financeTools = [
  defineTool<typeof period, ToolContext>({
    name: "finance_summary",
    description: "Income, spending, net savings and top spending categories for a period.",
    schema: period,
    handler: async (args, { userId }) => {
      const p = await resolvePeriod(userId, args);
      const [spend, income, byCat, cats] = await Promise.all([totalSpend(userId, p.from, p.toExclusive), totalIncome(userId, p.from, p.toExclusive), spendByCategory(userId, p.from, p.toExclusive), listCategories(userId)]);
      const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, v]) => ({ category: cats.find((c) => c.id === id)?.name ?? "Uncategorised", spent: inr(v), share: spend ? `${Math.round((v / spend) * 100)}%` : "0%" }));
      return { period: p.label, from: p.from, to: addDays(p.toExclusive, -1), income: inr(income), spending: inr(spend), net: inr(income - spend), topCategories: top };
    },
  }),
  defineTool({
    name: "finance_query_transactions",
    description: "Find transactions by text (merchant or description), category name, amount direction and period. Returns up to 25 rows plus the total.",
    schema: period.extend({
      text: z.string().optional().describe("Merchant or description contains this"),
      category: z.string().optional().describe("Category name, e.g. 'Food delivery'"),
      direction: z.enum(["in", "out", "any"]).default("any"),
      limit: z.number().int().min(1).max(25).default(10),
    }),
    handler: async (args, { userId }: ToolContext) => {
      const p = await resolvePeriod(userId, args);
      const T = schema.finTransaction;
      const cats = await listCategories(userId);
      const cat = args.category ? cats.find((c) => c.name.toLowerCase().includes(args.category!.toLowerCase()) || c.slug === args.category) : undefined;
      const cond = and(
        eq(T.userId, userId),
        isNull(T.deletedAt),
        gte(T.date, p.from),
        lt(T.date, p.toExclusive),
        args.text ? or(ilike(T.description, `%${args.text}%`), ilike(T.merchantName, `%${args.text}%`)) : undefined,
        cat ? eq(T.categoryId, cat.id) : undefined,
        args.direction === "in" ? sql`${T.amountMinor} > 0` : args.direction === "out" ? sql`${T.amountMinor} < 0` : undefined,
      );
      const rows = await db.select().from(T).where(cond).orderBy(desc(T.date)).limit(args.limit);
      const [tot] = await db.select({ sum: sql<string>`coalesce(sum(${T.amountMinor}),0)`, n: sql<number>`count(*)`.mapWith(Number) }).from(T).where(cond);
      return {
        period: p.label,
        matchedCategory: cat?.name ?? null,
        count: tot?.n ?? 0,
        total: inr(Number(tot?.sum ?? 0)),
        transactions: rows.map((r) => ({ id: r.id, date: r.date, merchant: r.merchantName ?? r.description, amount: inr(r.amountMinor), category: cats.find((c) => c.id === r.categoryId)?.name ?? null })),
      };
    },
  }),
  defineTool({
    name: "finance_compare_periods",
    description: "Compare spending by category between two periods (e.g. this cycle vs last cycle).",
    schema: z.object({ a: period, b: period }),
    handler: async ({ a, b }, { userId }: ToolContext) => {
      const [pa, pb] = await Promise.all([resolvePeriod(userId, a), resolvePeriod(userId, b)]);
      const [ca, cb, cats] = await Promise.all([spendByCategory(userId, pa.from, pa.toExclusive), spendByCategory(userId, pb.from, pb.toExclusive), listCategories(userId)]);
      const ids = new Set([...ca.keys(), ...cb.keys()]);
      const rows = [...ids].map((id) => ({ category: cats.find((c) => c.id === id)?.name ?? "Uncategorised", a: ca.get(id) ?? 0, b: cb.get(id) ?? 0 })).sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b)).slice(0, 10);
      return { a: pa.label, b: pb.label, rows: rows.map((r) => ({ category: r.category, [pa.label]: inr(r.a), [pb.label]: inr(r.b), change: inr(r.a - r.b) })) };
    },
  }),
  defineTool({
    name: "finance_safe_to_spend",
    description: "Today's safe-to-spend amount, days to payday, balances, and what is reserved for bills, cards and goals.",
    schema: z.object({}),
    handler: async (_a, { userId }: ToolContext) => {
      const o = await getOverview(userId);
      const s = o.safeToSpend;
      return { today: o.today, nextPayday: o.cycle.end, daysLeft: s.daysLeft, safeToday: inr(s.safeTodayMinor), dailyAllowance: inr(s.dailyAllowanceMinor), spentToday: inr(s.spentTodayMinor), availableUntilPayday: inr(s.availableMinor), reserved: { bills: inr(s.breakdown.bills), creditCards: inr(s.breakdown.cards), goals: inr(s.breakdown.goals), buffer: inr(s.breakdown.buffer) }, liquidBalance: inr(s.breakdown.liquid), status: s.status, upcoming: o.upcoming.slice(0, 8).map((u) => ({ what: u.label, amount: inr(u.amountMinor), due: u.dueDate })) };
    },
  }),
  defineTool({
    name: "finance_accounts",
    description: "All accounts with current balances, and net worth.",
    schema: z.object({}),
    handler: async (_a, { userId }: ToolContext) => {
      const a = await listAccounts(userId);
      return { accounts: a.map((x) => ({ name: x.name, type: x.kind, balance: inr(x.balanceMinor) })), netWorth: inr(a.reduce((s, x) => s + x.balanceMinor, 0)) };
    },
  }),
  defineTool({
    name: "finance_subscriptions",
    description: "Recurring payments and subscriptions with amount, cadence, next due date and yearly cost.",
    schema: z.object({}),
    handler: async (_a, { userId }: ToolContext) => {
      const r = (await listRecurring(userId)).filter((x) => x.status !== "ignored" && x.amountMinor < 0);
      return { totalPerMonth: inr(r.reduce((s, x) => s + x.monthlyMinor, 0)), items: r.map((x) => ({ name: x.merchant, amount: inr(x.amountMinor), cadence: x.cadence, nextDue: x.nextDue, perYear: inr(x.yearlyMinor), priceChange: x.priceChangeMinor ? inr(x.priceChangeMinor) : null, status: x.status })) };
    },
  }),
  defineTool({
    name: "finance_goals",
    description: "Savings goals with progress, projected completion date and the monthly amount needed.",
    schema: z.object({}),
    handler: async (_a, { userId }: ToolContext) => {
      const g = await listGoals(userId);
      return { goals: g.map((x) => ({ name: x.name, saved: inr(x.savedMinor), target: inr(x.targetMinor), progress: `${Math.round((x.savedMinor / x.targetMinor) * 100)}%`, targetDate: x.targetDate, projectedDate: x.projectedDate, neededPerMonth: x.requiredMonthlyMinor ? inr(x.requiredMonthlyMinor) : null })) };
    },
  }),
];

export async function financeAssistantContext(userId: string): Promise<string> {
  const { today, cycle } = await userClock(userId);
  const accounts = await listAccounts(userId);
  return `Today is ${today}. Current pay cycle: ${cycle.start} to ${addDays(cycle.end, -1)} (next payday ${cycle.end}). Accounts: ${accounts.map((a) => `${a.name} (${a.kind})`).join(", ") || "none yet"}.`;
}

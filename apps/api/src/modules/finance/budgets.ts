import { and, eq, isNull } from "drizzle-orm";
import { daysBetween } from "@life/core";
import type { BudgetLineDTO } from "@life/core/finance";
import { db, schema } from "../../lib/db";
import { notFound } from "../../lib/http";
import { userClock } from "../../lib/settings";
import { listCategories } from "./categories";
import { spendByCategory, totalSpend } from "./spending";

const B = schema.finBudget;

export async function listBudgets(userId: string): Promise<{ cycle: { start: string; end: string; dayIndex: number; days: number }; lines: BudgetLineDTO[]; suggestions: Array<{ categoryId: string; name: string; averageMinor: number }> }> {
  const { today, cycle } = await userClock(userId);
  const rows = await db.select().from(B).where(eq(B.userId, userId));
  const cats = await listCategories(userId);
  const spent = await spendByCategory(userId, cycle.start, cycle.end);
  const overallSpent = await totalSpend(userId, cycle.start, cycle.end);
  const dayIndex = Math.min(cycle.days, daysBetween(cycle.start, today) + 1);
  const frac = dayIndex / cycle.days;
  const lines: BudgetLineDTO[] = rows
    .map((b) => {
      const cat = b.categoryId ? cats.find((c) => c.id === b.categoryId) : null;
      return {
        id: b.id,
        categoryId: b.categoryId,
        name: cat?.name ?? "All spending",
        icon: cat?.icon ?? "wallet",
        amountMinor: b.amountMinor,
        spentMinor: b.categoryId ? (spent.get(b.categoryId) ?? 0) : overallSpent,
        expectedToDateMinor: Math.round(b.amountMinor * frac),
      };
    })
    .sort((a, b) => (a.categoryId === null ? -1 : b.categoryId === null ? 1 : b.spentMinor / b.amountMinor - a.spentMinor / a.amountMinor));

  // Suggest budgets for the biggest unbudgeted categories, from the last 3 cycles' average.
  const budgeted = new Set(rows.map((r) => r.categoryId));
  const threeBack = new Date(cycle.start);
  threeBack.setMonth(threeBack.getMonth() - 3);
  const from = `${threeBack.getFullYear()}-${String(threeBack.getMonth() + 1).padStart(2, "0")}-${String(threeBack.getDate()).padStart(2, "0")}`;
  const hist = await spendByCategory(userId, from, cycle.start);
  const suggestions = [...hist.entries()]
    .filter(([id]) => id && !budgeted.has(id))
    .map(([id, v]) => ({ categoryId: id!, name: cats.find((c) => c.id === id)?.name ?? "", averageMinor: Math.round(v / 3 / 10_000) * 10_000 }))
    .filter((s) => s.averageMinor >= 50_000 && s.name)
    .sort((a, b) => b.averageMinor - a.averageMinor)
    .slice(0, 5);
  return { cycle: { start: cycle.start, end: cycle.end, dayIndex, days: cycle.days }, lines, suggestions };
}

export async function upsertBudget(userId: string, categoryId: string | null, amountMinor: number): Promise<void> {
  if (categoryId) {
    const cats = await listCategories(userId);
    if (!cats.some((c) => c.id === categoryId)) throw notFound("Category");
  }
  const cond = and(eq(B.userId, userId), categoryId ? eq(B.categoryId, categoryId) : isNull(B.categoryId));
  const [existing] = await db.select().from(B).where(cond);
  if (existing) await db.update(B).set({ amountMinor }).where(eq(B.id, existing.id));
  else await db.insert(B).values({ userId, categoryId, amountMinor });
}

export async function deleteBudget(userId: string, id: string): Promise<void> {
  await db.delete(B).where(and(eq(B.userId, userId), eq(B.id, id)));
}

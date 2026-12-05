import { and, asc, eq, sql } from "drizzle-orm";
import { addDays, daysBetween } from "@life/core";
import type { GoalDTO } from "@life/core/finance";
import type { z } from "zod";
import type { goalCreate, goalUpdate } from "@life/core/finance";
import { db, schema } from "../../lib/db";
import { recordEvent } from "../../lib/events";
import { notFound } from "../../lib/http";
import { userClock } from "../../lib/settings";

const G = schema.finGoal;
const GC = schema.finGoalContribution;

export async function listGoals(userId: string, includeArchived = false): Promise<GoalDTO[]> {
  const { today } = await userClock(userId);
  const goals = await db.select().from(G).where(and(eq(G.userId, userId), includeArchived ? undefined : eq(G.archived, false))).orderBy(asc(G.createdAt));
  const sums = await db
    .select({
      goalId: GC.goalId,
      saved: sql<string>`sum(${GC.amountMinor})`,
      last90: sql<string>`coalesce(sum(${GC.amountMinor}) filter (where ${GC.date} > ${addDays(today, -90)}), 0)`,
    })
    .from(GC)
    .where(eq(GC.userId, userId))
    .groupBy(GC.goalId);
  const rows = goals.map((goal) => {
    const s = sums.find((x) => x.goalId === goal.id);
    return { goal, saved: s?.saved ?? "0", last90: s?.last90 ?? "0" };
  });
  return rows.map(({ goal, saved, last90 }) => {
    const savedMinor = Number(saved);
    const remaining = Math.max(0, goal.targetMinor - savedMinor);
    // Pace: the planned monthly amount, or what was actually saved over the last 3 months.
    const pace = Math.max(goal.monthlyContributionMinor, Math.round(Number(last90) / 3));
    const projectedDate = remaining === 0 ? today : pace > 0 ? addDays(today, Math.ceil((remaining / pace) * 30.44)) : null;
    const monthsLeft = goal.targetDate ? Math.max(0.5, daysBetween(today, goal.targetDate) / 30.44) : null;
    return {
      id: goal.id,
      name: goal.name,
      icon: goal.icon,
      targetMinor: goal.targetMinor,
      savedMinor,
      targetDate: goal.targetDate,
      monthlyContributionMinor: goal.monthlyContributionMinor,
      projectedDate,
      requiredMonthlyMinor: monthsLeft ? Math.ceil(remaining / monthsLeft) : null,
      archived: goal.archived,
    };
  });
}

export async function createGoal(userId: string, input: z.infer<typeof goalCreate>): Promise<string> {
  const [row] = await db
    .insert(G)
    .values({ userId, name: input.name, icon: input.icon, targetMinor: input.targetMinor, targetDate: input.targetDate ?? null, monthlyContributionMinor: input.monthlyContributionMinor, linkedAccountId: input.linkedAccountId ?? null })
    .returning({ id: G.id });
  return row!.id;
}

export async function updateGoal(userId: string, id: string, patch: z.infer<typeof goalUpdate>): Promise<void> {
  const r = await db
    .update(G)
    .set({
      ...(patch.name !== undefined && { name: patch.name }),
      ...(patch.icon !== undefined && { icon: patch.icon }),
      ...(patch.targetMinor !== undefined && { targetMinor: patch.targetMinor }),
      ...(patch.targetDate !== undefined && { targetDate: patch.targetDate }),
      ...(patch.monthlyContributionMinor !== undefined && { monthlyContributionMinor: patch.monthlyContributionMinor }),
      ...(patch.archived !== undefined && { archived: patch.archived }),
    })
    .where(and(eq(G.userId, userId), eq(G.id, id)))
    .returning({ id: G.id });
  if (!r.length) throw notFound("Goal");
}

export async function deleteGoal(userId: string, id: string): Promise<void> {
  await db.delete(G).where(and(eq(G.userId, userId), eq(G.id, id)));
}

export async function addContribution(userId: string, goalId: string, amountMinor: number, date: string, note?: string): Promise<void> {
  const [goal] = await db.select().from(G).where(and(eq(G.userId, userId), eq(G.id, goalId)));
  if (!goal) throw notFound("Goal");
  await db.insert(GC).values({ goalId, userId, amountMinor, date, note: note ?? null });
  await recordEvent(db, { userId, module: "finance", kind: "finance.goal.contribution", subjectId: goalId, payload: { amountMinor, goal: goal.name } });
}

/** Money promised to goals this cycle and not yet moved: reserved by safe-to-spend. */
export async function goalSetAside(userId: string, cycleStart: string): Promise<number> {
  const goals = await db.select().from(G).where(and(eq(G.userId, userId), eq(G.archived, false)));
  let total = 0;
  for (const g of goals) {
    if (!g.monthlyContributionMinor) continue;
    const [r] = await db.select({ v: sql<string>`coalesce(sum(${GC.amountMinor}), 0)` }).from(GC).where(and(eq(GC.goalId, g.id), sql`${GC.date} >= ${cycleStart}`));
    total += Math.max(0, g.monthlyContributionMinor - Number(r?.v ?? 0));
  }
  return total;
}

/**
 * Sample habits for "Explore with sample data": about two months of believable
 * history (generated in @life/core so the hosted demo shows the same thing).
 * Tagged `demo` so they can be removed again in one go.
 */
import { and, eq } from "drizzle-orm";
import { todayIn } from "@life/core";
import { buildDemoHabits } from "@life/core/habits";
import { db, schema } from "../../lib/db";
import { getSettings } from "../../lib/settings";

export async function hasHabitDemo(userId: string): Promise<boolean> {
  const rows = await db.select({ id: schema.habit.id }).from(schema.habit).where(and(eq(schema.habit.userId, userId), eq(schema.habit.demo, true))).limit(1);
  return rows.length > 0;
}

export async function loadHabitDemo(userId: string): Promise<{ habits: number }> {
  if (await hasHabitDemo(userId)) return { habits: 0 };
  const settings = await getSettings(userId);
  const { start, habits } = buildDemoHabits(todayIn(settings.timeZone));
  await db.transaction(async (tx) => {
    for (const [sort, d] of habits.entries()) {
      const { checkins, ...fields } = d;
      const [h] = await tx.insert(schema.habit).values({ userId, ...fields, startDate: start, demo: true, sort }).returning({ id: schema.habit.id });
      if (checkins.length) await tx.insert(schema.habitCheckin).values(checkins.map((c) => ({ userId, habitId: h!.id, date: c.date, status: "done" as const, value: c.value })));
    }
  });
  return { habits: habits.length };
}

export async function removeHabitDemo(userId: string): Promise<void> {
  await db.delete(schema.habit).where(and(eq(schema.habit.userId, userId), eq(schema.habit.demo, true)));
}

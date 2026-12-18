/**
 * Sample habits for "Explore with sample data": about two months of believable
 * history. Tagged `demo` so they can be removed again in one go.
 */
import { and, eq } from "drizzle-orm";
import { addDays, daysBetween, todayIn } from "@life/core";
import { isoWeekday } from "@life/core/habits";
import { db, schema } from "../../lib/db";
import { getSettings } from "../../lib/settings";

function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export async function hasHabitDemo(userId: string): Promise<boolean> {
  const rows = await db.select({ id: schema.habit.id }).from(schema.habit).where(and(eq(schema.habit.userId, userId), eq(schema.habit.demo, true))).limit(1);
  return rows.length > 0;
}

export async function loadHabitDemo(userId: string): Promise<{ habits: number }> {
  if (await hasHabitDemo(userId)) return { habits: 0 };
  const settings = await getSettings(userId);
  const today = todayIn(settings.timeZone);
  const start = addDays(today, -60);
  const r = rng(20261218);

  // chance: probability of a tick on a normal day; recent: an override for the last N days (to shape the streak).
  const defs = [
    { name: "Meditate", icon: "brain", color: "violet", kind: "check", target: 1, unit: null, scheduleType: "daily", days: [], timesPerWeek: 7, chance: 0.88, streakDays: 12 },
    { name: "Drink water", icon: "droplets", color: "blue", kind: "count", target: 8, unit: "glasses", scheduleType: "daily", days: [], timesPerWeek: 7, chance: 0.8, streakDays: 5 },
    { name: "Walk 30 min", icon: "footprints", color: "green", kind: "check", target: 1, unit: null, scheduleType: "days", days: [1, 2, 3, 4, 5], timesPerWeek: 7, chance: 0.75, streakDays: 3 },
    { name: "Read 20 pages", icon: "book-open", color: "orange", kind: "count", target: 20, unit: "pages", scheduleType: "daily", days: [], timesPerWeek: 7, chance: 0.55, streakDays: 0 },
    { name: "Workout", icon: "dumbbell", color: "orange", kind: "check", target: 1, unit: null, scheduleType: "weekly", days: [], timesPerWeek: 4, chance: 0.5, streakDays: 0 },
  ] as const;

  await db.transaction(async (tx) => {
    let sort = 0;
    for (const d of defs) {
      const [h] = await tx
        .insert(schema.habit)
        .values({ userId, name: d.name, icon: d.icon, color: d.color, kind: d.kind, target: d.target, unit: d.unit, scheduleType: d.scheduleType, days: [...d.days], timesPerWeek: d.timesPerWeek, startDate: start, demo: true, sort: sort++ })
        .returning();
      const rows: Array<typeof schema.habitCheckin.$inferInsert> = [];
      for (let i = 0; i <= daysBetween(start, today); i++) {
        const date = addDays(start, i);
        const fromEnd = daysBetween(date, today);
        const scheduled = d.scheduleType !== "days" || (d.days as readonly number[]).includes(isoWeekday(date));
        if (!scheduled) continue;
        // The last `streakDays` days are all ticked (today left open so the UI shows a pending item); the day before that is a miss.
        const inStreak = d.streakDays > 0 && fromEnd >= 1 && fromEnd <= d.streakDays;
        const breakDay = d.streakDays > 0 && fromEnd === d.streakDays + 1;
        let tick = inStreak ? true : breakDay ? false : r() < d.chance;
        if (fromEnd === 0) tick = false;
        if (!tick) continue;
        const value = d.kind === "count" ? (inStreak || r() < 0.75 ? d.target : Math.max(1, Math.round(d.target * (0.5 + r() * 0.4)))) : 1;
        rows.push({ userId, habitId: h!.id, date, status: "done", value });
      }
      if (rows.length) await tx.insert(schema.habitCheckin).values(rows);
    }
    await tx.insert(schema.habit).values({ userId, name: "No-spend day", icon: "piggy-bank", color: "green", kind: "check", target: 1, scheduleType: "daily", days: [], timesPerWeek: 7, autoSource: "no_spend", startDate: start, demo: true, sort });
  });
  return { habits: defs.length + 1 };
}

export async function removeHabitDemo(userId: string): Promise<void> {
  await db.delete(schema.habit).where(and(eq(schema.habit.userId, userId), eq(schema.habit.demo, true)));
}

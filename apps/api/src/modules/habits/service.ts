/**
 * Habits: reads and writes, and the shaping of rows into the DTOs the web app
 * renders. All streak/schedule maths lives in @life/core/habits; this file
 * only loads data and persists changes.
 */
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { addDays } from "@life/core";
import {
  completionRate,
  computeStreak,
  dayState,
  isDueToday,
  recentDays,
  totalDone,
  weekProgress,
  type CheckinRecord,
  type CheckinRequest,
  type CheckinResult,
  type HabitCreate,
  type HabitDetailDTO,
  type HabitDTO,
  type HabitRule,
  type HabitStatsDTO,
  type HabitsTodayDTO,
  type HabitUpdate,
  type PauseRange,
} from "@life/core/habits";
import { db, schema } from "../../lib/db";
import { recordEvent } from "../../lib/events";
import { HttpError, notFound } from "../../lib/http";
import { userClock } from "../../lib/settings";
import { spendingWhere } from "../finance/spending";

const H = schema.habit;
const C = schema.habitCheckin;
const P = schema.habitPause;

export type HabitRow = typeof H.$inferSelect;

/** How far back a check-in can be logged. */
const MAX_BACKFILL_DAYS = 120;

export function ruleOf(h: HabitRow): HabitRule {
  return { kind: h.kind, target: h.target, scheduleType: h.scheduleType, days: h.days, timesPerWeek: h.timesPerWeek, startDate: h.startDate };
}

interface Loaded {
  habit: HabitRow;
  rule: HabitRule;
  checkins: Map<string, CheckinRecord>;
  pauses: PauseRange[];
}

/**
 * "No-spend day" ticks itself: every day since the user's first transaction
 * with no spending (the same definition the rest of the app uses) is done.
 * Before any transactions exist it stays empty rather than claiming a streak.
 */
async function noSpendCheckins(userId: string, from: string, today: string): Promise<Map<string, CheckinRecord>> {
  const T = schema.finTransaction;
  const out = new Map<string, CheckinRecord>();
  const [first] = await db.select({ d: sql<string | null>`min(${T.date})` }).from(T).where(and(eq(T.userId, userId), isNull(T.deletedAt)));
  if (!first?.d) return out;
  const start = first.d > from ? first.d : from;
  const spent = await db
    .selectDistinct({ date: T.date })
    .from(T)
    .leftJoin(schema.finCategory, eq(schema.finCategory.id, T.categoryId))
    .where(spendingWhere(userId, start, addDays(today, 1)));
  const spentDays = new Set(spent.map((r) => r.date));
  for (let d = start; d <= today; d = addDays(d, 1)) if (!spentDays.has(d)) out.set(d, { status: "done", value: 1 });
  return out;
}

async function load(userId: string, today: string, opts: { ids?: string[]; includeArchived?: boolean } = {}): Promise<Loaded[]> {
  const rows = await db
    .select()
    .from(H)
    .where(and(eq(H.userId, userId), opts.includeArchived ? undefined : eq(H.archived, false), opts.ids ? inArray(H.id, opts.ids) : undefined))
    .orderBy(asc(H.sort), asc(H.createdAt));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [checkins, pauses] = await Promise.all([
    db.select({ habitId: C.habitId, date: C.date, status: C.status, value: C.value }).from(C).where(and(eq(C.userId, userId), inArray(C.habitId, ids))),
    db.select().from(P).where(and(eq(P.userId, userId), inArray(P.habitId, ids))),
  ]);
  return Promise.all(
    rows.map(async (habit) => {
      const map = new Map<string, CheckinRecord>();
      if (habit.autoSource === "no_spend") for (const [d, r] of await noSpendCheckins(userId, habit.startDate, today)) map.set(d, r);
      else for (const c of checkins) if (c.habitId === habit.id) map.set(c.date, { status: c.status, value: c.value });
      return { habit, rule: ruleOf(habit), checkins: map, pauses: pauses.filter((p) => p.habitId === habit.id).map((p) => ({ from: p.fromDate, to: p.toDate })) };
    }),
  );
}

export function toDTO({ habit, rule, checkins, pauses }: Loaded, today: string): HabitDTO {
  const streak = computeStreak(rule, checkins, pauses, today);
  return {
    id: habit.id,
    name: habit.name,
    icon: habit.icon,
    color: habit.color,
    kind: habit.kind,
    target: habit.target,
    unit: habit.unit,
    scheduleType: habit.scheduleType,
    days: habit.days,
    timesPerWeek: habit.timesPerWeek,
    reminderTime: habit.reminderTime,
    autoSource: habit.autoSource,
    startDate: habit.startDate,
    archived: habit.archived,
    paused: pauses.some((p) => p.to === null),
    sort: habit.sort,
    today: { state: dayState(rule, checkins, pauses, today, today), value: checkins.get(today)?.value ?? 0, dueToday: isDueToday(rule, checkins, pauses, today) },
    streak,
    week: recentDays(rule, checkins, pauses, today, 7),
    weekProgress: rule.scheduleType === "weekly" ? weekProgress(rule, checkins, pauses, today) : null,
    rate30: completionRate(rule, checkins, pauses, today, 30),
  };
}

export async function listHabits(userId: string, includeArchived = false): Promise<HabitsTodayDTO> {
  const { today } = await userClock(userId);
  const loaded = await load(userId, today, { includeArchived });
  const habits = loaded.map((l) => toDTO(l, today));
  const active = habits.filter((h) => !h.archived && !h.paused && h.today.dueToday);
  return {
    today,
    habits,
    summary: { due: active.length, done: active.filter((h) => h.today.state === "done").length },
    hasDemo: (await db.select({ id: H.id }).from(H).where(and(eq(H.userId, userId), eq(H.demo, true))).limit(1)).length > 0,
  };
}

async function loadOne(userId: string, id: string): Promise<{ l: Loaded; today: string }> {
  const { today } = await userClock(userId);
  const [l] = await load(userId, today, { ids: [id], includeArchived: true });
  if (!l) throw notFound("Habit");
  return { l, today };
}

export async function getHabit(userId: string, id: string): Promise<HabitDTO> {
  const { l, today } = await loadOne(userId, id);
  return toDTO(l, today);
}

export async function getHabitDetail(userId: string, id: string): Promise<HabitDetailDTO> {
  const { l, today } = await loadOne(userId, id);
  const dto = toDTO(l, today);
  return {
    habit: dto,
    days: recentDays(l.rule, l.checkins, l.pauses, today, 91),
    stats: statsOf(l, today),
  };
}

/** Every habit with its consistency stats, for the assistant. */
export async function allHabitStats(userId: string): Promise<{ today: string; items: Array<{ habit: HabitDTO; stats: HabitStatsDTO }> }> {
  const { today } = await userClock(userId);
  const loaded = await load(userId, today, { includeArchived: true });
  return { today, items: loaded.map((l) => ({ habit: toDTO(l, today), stats: statsOf(l, today) })) };
}

function statsOf(l: Loaded, today: string): HabitStatsDTO {
  return {
    rate7: completionRate(l.rule, l.checkins, l.pauses, today, 7),
    rate30: completionRate(l.rule, l.checkins, l.pauses, today, 30),
    rate90: completionRate(l.rule, l.checkins, l.pauses, today, 90),
    totalDone: totalDone(l.rule, l.checkins, today),
    streak: computeStreak(l.rule, l.checkins, l.pauses, today),
  };
}

export async function createHabit(userId: string, input: HabitCreate): Promise<HabitDTO> {
  const { today } = await userClock(userId);
  const [top] = await db.select({ next: sql<number>`coalesce(max(${H.sort}), -1) + 1` }).from(H).where(eq(H.userId, userId));
  const [row] = await db
    .insert(H)
    .values({ userId, ...input, startDate: today, sort: Number(top?.next ?? 0) })
    .returning();
  await recordEvent(db, { userId, module: "habits", kind: "habits.habit.created", subjectId: row!.id, payload: { name: row!.name } });
  return getHabit(userId, row!.id);
}

export async function updateHabit(userId: string, id: string, patch: HabitUpdate): Promise<HabitDTO> {
  const [existing] = await db.select().from(H).where(and(eq(H.id, id), eq(H.userId, userId)));
  if (!existing) throw notFound("Habit");
  if (existing.autoSource) {
    // Auto-tracked habits keep their rules; only presentation and state can change.
    const { name, icon, color, archived, reminderTime } = patch;
    patch = { ...(name !== undefined && { name }), ...(icon !== undefined && { icon }), ...(color !== undefined && { color }), ...(archived !== undefined && { archived }), ...(reminderTime !== undefined && { reminderTime }) };
  }
  const next = { ...existing, ...patch };
  await db
    .update(H)
    .set({
      ...(patch.name !== undefined && { name: patch.name }),
      ...(patch.icon !== undefined && { icon: patch.icon }),
      ...(patch.color !== undefined && { color: patch.color }),
      ...(patch.kind !== undefined && { kind: patch.kind }),
      ...(patch.kind !== undefined || patch.target !== undefined ? { target: next.kind === "check" ? 1 : next.target } : {}),
      ...(patch.unit !== undefined && { unit: next.kind === "check" ? null : patch.unit }),
      ...(patch.scheduleType !== undefined && { scheduleType: patch.scheduleType }),
      ...(patch.scheduleType !== undefined || patch.days !== undefined ? { days: next.scheduleType === "days" ? [...new Set(next.days)].sort((a, b) => a - b) : [] } : {}),
      ...(patch.scheduleType !== undefined || patch.timesPerWeek !== undefined ? { timesPerWeek: next.scheduleType === "weekly" ? next.timesPerWeek : 7 } : {}),
      ...(patch.reminderTime !== undefined && { reminderTime: patch.reminderTime }),
      ...(patch.archived !== undefined && { archived: patch.archived }),
      updatedAt: new Date(),
    })
    .where(eq(H.id, id));
  await recordEvent(db, { userId, module: "habits", kind: "habits.habit.updated", subjectId: id, payload: { name: next.name, archived: next.archived } });
  return getHabit(userId, id);
}

export async function deleteHabit(userId: string, id: string): Promise<void> {
  const res = await db.delete(H).where(and(eq(H.id, id), eq(H.userId, userId))).returning({ id: H.id });
  if (!res.length) throw notFound("Habit");
}

export async function reorderHabits(userId: string, ids: string[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const [i, id] of ids.entries()) await tx.update(H).set({ sort: i }).where(and(eq(H.id, id), eq(H.userId, userId)));
  });
}

export async function setCheckin(userId: string, id: string, req: CheckinRequest): Promise<CheckinResult> {
  const { today } = await userClock(userId);
  const [habit] = await db.select().from(H).where(and(eq(H.id, id), eq(H.userId, userId)));
  if (!habit) throw notFound("Habit");
  if (habit.autoSource) throw new HttpError(400, "auto_tracked", "This habit ticks itself from your transactions");
  const date = req.date ?? today;
  if (date > today) throw new HttpError(400, "future_date", "You can't check in for a day that hasn't happened yet");
  if (date < addDays(today, -MAX_BACKFILL_DAYS)) throw new HttpError(400, "too_old", `You can only change the last ${MAX_BACKFILL_DAYS} days`);

  const [prev] = await db.select().from(C).where(and(eq(C.habitId, id), eq(C.date, date)));
  const before = prev ? { status: prev.status, value: prev.value } : null;

  // Logging a day before the habit "started" moves the start back so it counts.
  if (date < habit.startDate) await db.update(H).set({ startDate: date }).where(eq(H.id, id));

  let kind: "habits.checkin" | "habits.skip" | "habits.checkin.cleared" | null = null;
  if (req.skip) {
    await db.insert(C).values({ userId, habitId: id, date, status: "skipped", value: 0 }).onConflictDoUpdate({ target: [C.habitId, C.date], set: { status: "skipped", value: 0, updatedAt: new Date() } });
    kind = "habits.skip";
  } else {
    const raw = req.value ?? habit.target;
    const value = habit.kind === "check" ? Math.min(1, raw) : raw;
    if (value === 0) {
      await db.delete(C).where(and(eq(C.habitId, id), eq(C.date, date)));
      if (before) kind = "habits.checkin.cleared";
    } else {
      await db.insert(C).values({ userId, habitId: id, date, status: "done", value }).onConflictDoUpdate({ target: [C.habitId, C.date], set: { status: "done", value, updatedAt: new Date() } });
      // Only the tick that completes the day goes on the timeline, not every +1 on a counter.
      const wasComplete = before?.status === "done" && before.value >= habit.target;
      if (value >= habit.target && !wasComplete) kind = "habits.checkin";
    }
  }
  if (kind) await recordEvent(db, { userId, module: "habits", kind, subjectId: id, payload: { name: habit.name, date, before }, occurredAt: new Date() });
  return { habit: await getHabit(userId, id), before };
}

export async function pauseHabit(userId: string, id: string): Promise<HabitDTO> {
  const { today } = await userClock(userId);
  const [habit] = await db.select({ id: H.id }).from(H).where(and(eq(H.id, id), eq(H.userId, userId)));
  if (!habit) throw notFound("Habit");
  const open = await db.select({ id: P.id }).from(P).where(and(eq(P.habitId, id), isNull(P.toDate)));
  if (!open.length) await db.insert(P).values({ userId, habitId: id, fromDate: today });
  return getHabit(userId, id);
}

export async function resumeHabit(userId: string, id: string): Promise<HabitDTO> {
  const { today } = await userClock(userId);
  const [habit] = await db.select({ id: H.id }).from(H).where(and(eq(H.id, id), eq(H.userId, userId)));
  if (!habit) throw notFound("Habit");
  const yesterday = addDays(today, -1);
  const open = await db.select().from(P).where(and(eq(P.habitId, id), isNull(P.toDate)));
  for (const p of open) {
    if (p.fromDate > yesterday) await db.delete(P).where(eq(P.id, p.id));
    else await db.update(P).set({ toDate: yesterday }).where(eq(P.id, p.id));
  }
  return getHabit(userId, id);
}

/** Local "HH:MM" in a time zone. */
function clockTime(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}

/** Bell items for habits whose reminder time has passed and are still open today. */
export async function habitNotifications(userId: string) {
  const { today, settings } = await userClock(userId);
  const now = clockTime(settings.timeZone);
  const loaded = await load(userId, today);
  return loaded
    .map((l) => toDTO(l, today))
    .filter((h) => h.reminderTime && h.reminderTime <= now && !h.paused && h.today.dueToday && h.today.state !== "done" && h.today.state !== "skipped")
    .map((h) => ({ id: `habit-${h.id}`, kind: "habit_due" as const, params: { name: h.name, time: h.reminderTime! }, amountMinor: null, href: "/habits" }));
}

export async function exportHabits(userId: string) {
  return {
    habits: await db.select().from(H).where(eq(H.userId, userId)),
    checkins: await db.select().from(C).where(eq(C.userId, userId)),
    pauses: await db.select().from(P).where(eq(P.userId, userId)),
  };
}


/** A few lines of live context for the assistant's system prompt. */
export async function habitsAssistantContext(userId: string): Promise<string> {
  const { summary, habits } = await listHabits(userId);
  if (!habits.length) return "";
  const open = habits.filter((h) => !h.paused && h.today.dueToday && h.today.state !== "done" && h.streak.current >= 3).map((h) => `${h.name} (${h.streak.current}-${h.streak.unit} streak)`);
  const best = [...habits].sort((a, b) => b.streak.current - a.streak.current)[0];
  const lines = [`Habits: ${summary.done} of ${summary.due} due today are done.`];
  if (best && best.streak.current > 0) lines.push(`Longest running streak: ${best.name}, ${best.streak.current} ${best.streak.unit}s.`);
  if (open.length) lines.push(`Streaks still open today: ${open.join(", ")}.`);
  return lines.join(" ");
}

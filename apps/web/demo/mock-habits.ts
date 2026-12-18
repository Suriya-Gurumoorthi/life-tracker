/**
 * Habits for the hosted demo. Runs the same pure builders the API uses
 * (@life/core/habits), so streaks, rates and week dots are the real thing,
 * just kept in memory. A reload resets it.
 */
import { addDays } from "@life/core";
import { buildDemoHabits, habitCreate, habitUpdate, toHabitDetail, toHabitDTO, type CheckinRecord, type HabitDTO, type HabitMeta, type PauseRange, type HabitsTodayDTO } from "@life/core/habits";
import type { TransactionDTO } from "@life/core/finance";

interface Entry {
  meta: HabitMeta;
  checkins: Map<string, CheckinRecord>;
  pauses: PauseRange[];
}

interface Ctx {
  today: string;
  txns: () => TransactionDTO[];
  fail: (status: number, message: string) => Error;
  uid: () => string;
}

let entries: Entry[] | null = null;

function seed(ctx: Ctx): Entry[] {
  const { start, habits } = buildDemoHabits(ctx.today);
  return habits.map((d, sort) => {
    const { checkins, ...rest } = d;
    return {
      meta: { id: ctx.uid(), ...rest, reminderTime: null, startDate: start, archived: false, sort },
      checkins: new Map(checkins.map((c) => [c.date, { status: "done" as const, value: c.value }])),
      pauses: [],
    };
  });
}

/** Same rule as the API: a day with no spending since the first transaction counts as done. */
function noSpend(ctx: Ctx, from: string): Map<string, CheckinRecord> {
  const live = ctx.txns().filter((t) => !(t as TransactionDTO & { deleted?: boolean }).deleted);
  const out = new Map<string, CheckinRecord>();
  if (!live.length) return out;
  const first = live.reduce((m, t) => (t.date < m ? t.date : m), live[0]!.date);
  const spent = new Set(live.filter((t) => t.amountMinor < 0 && !t.transferGroupId).map((t) => t.date));
  for (let d = first > from ? first : from; d <= ctx.today; d = addDays(d, 1)) if (!spent.has(d)) out.set(d, { status: "done", value: 1 });
  return out;
}

const history = (e: Entry, ctx: Ctx) => (e.meta.autoSource === "no_spend" ? noSpend(ctx, e.meta.startDate) : e.checkins);
const dto = (e: Entry, ctx: Ctx): HabitDTO => toHabitDTO(e.meta, history(e, ctx), e.pauses, ctx.today);

function list(ctx: Ctx, archived: boolean): HabitsTodayDTO {
  const habits = entries!.filter((e) => archived || !e.meta.archived).map((e) => dto(e, ctx));
  const live = habits.filter((h) => !h.archived && !h.paused && h.today.dueToday);
  return { today: ctx.today, habits, summary: { due: live.length, done: live.filter((h) => h.today.state === "done").length }, hasDemo: false };
}

/** Returns undefined for paths that aren't habits, so the main router can carry on. */
export function handleHabits(method: string, path: string, q: URLSearchParams, body: unknown, ctx: Ctx): unknown {
  if (!path.startsWith("/habits")) return undefined;
  entries ??= seed(ctx);
  const b = (body ?? {}) as Record<string, any>;
  const parts = path.split("/").filter(Boolean); // ["habits", id?, action?]
  const id = parts[1];
  const action = parts[2];
  const find = () => {
    const e = entries!.find((x) => x.meta.id === id);
    if (!e) throw ctx.fail(404, "Habit not found");
    return e;
  };

  if (!id) {
    if (method === "GET") return list(ctx, q.get("archived") === "1");
    if (method === "POST") {
      const input = habitCreate.parse(b);
      const e: Entry = { meta: { id: ctx.uid(), ...input, startDate: ctx.today, archived: false, sort: entries.length }, checkins: new Map(), pauses: [] };
      entries.push(e);
      return dto(e, ctx);
    }
  }
  if (id === "reorder" && method === "PUT") {
    const order: string[] = b.ids ?? [];
    entries.sort((a, c) => order.indexOf(a.meta.id) - order.indexOf(c.meta.id));
    entries.forEach((e, i) => (e.meta.sort = i));
    return { ok: true };
  }
  if (id === "demo") {
    if (method === "GET") return { loaded: true };
    throw ctx.fail(400, "Sample habits can't be removed in this demo.");
  }
  if (!action) {
    if (method === "GET") {
      const e = find();
      return toHabitDetail(e.meta, history(e, ctx), e.pauses, ctx.today);
    }
    if (method === "PATCH") {
      const e = find();
      const patch = habitUpdate.parse(b);
      if (e.meta.autoSource) {
        const { name, icon, color, archived, reminderTime } = patch;
        Object.assign(e.meta, JSON.parse(JSON.stringify({ name, icon, color, archived, reminderTime })));
      } else Object.assign(e.meta, patch);
      if (e.meta.kind === "check") Object.assign(e.meta, { target: 1, unit: null });
      if (e.meta.scheduleType !== "days") e.meta.days = [];
      if (e.meta.scheduleType !== "weekly") e.meta.timesPerWeek = 7;
      return dto(e, ctx);
    }
    if (method === "DELETE") {
      find();
      entries = entries.filter((x) => x.meta.id !== id);
      return { ok: true };
    }
  }
  if (action === "checkin" && method === "POST") {
    const e = find();
    if (e.meta.autoSource) throw ctx.fail(400, "This habit ticks itself from your transactions");
    const date: string = b.date ?? ctx.today;
    if (date > ctx.today) throw ctx.fail(400, "You can't check in for a day that hasn't happened yet");
    const prev = e.checkins.get(date);
    const before = prev ? { ...prev } : null;
    if (date < e.meta.startDate) e.meta.startDate = date;
    if (b.skip) e.checkins.set(date, { status: "skipped", value: 0 });
    else {
      const raw: number = b.value ?? e.meta.target;
      const value = e.meta.kind === "check" ? Math.min(1, raw) : raw;
      if (value === 0) e.checkins.delete(date);
      else e.checkins.set(date, { status: "done", value });
    }
    return { habit: dto(e, ctx), before };
  }
  if ((action === "pause" || action === "resume") && method === "POST") {
    const e = find();
    const open = e.pauses.find((p) => p.to === null);
    if (action === "pause" && !open) e.pauses.push({ from: ctx.today, to: null });
    if (action === "resume" && open) {
      if (open.from > addDays(ctx.today, -1)) e.pauses = e.pauses.filter((p) => p !== open);
      else open.to = addDays(ctx.today, -1);
    }
    return dto(e, ctx);
  }
  throw ctx.fail(404, `Not available in the demo (${method} ${path})`);
}

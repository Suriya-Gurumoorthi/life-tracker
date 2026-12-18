import { describe, expect, it } from "vitest";
import { addDays } from "../dates";
import { parseHabitQuickAdd } from "./quick-add";
import { habitCreate } from "./schemas";
import { completionRate, computeStreak, dayState, isDueToday, isoWeekday, recentDays, weekProgress, weekStart } from "./schedule";
import type { CheckinMap, CheckinRecord, HabitRule, PauseRange } from "./types";

// 2026-12-16 is a Wednesday.
const TODAY = "2026-12-16";
const rule = (over: Partial<HabitRule> = {}): HabitRule => ({ kind: "check", target: 1, scheduleType: "daily", days: [], timesPerWeek: 7, startDate: "2026-11-01", ...over });
const done: CheckinRecord = { status: "done", value: 1 };
const skip: CheckinRecord = { status: "skipped", value: 0 };
const map = (entries: Array<[string, CheckinRecord]>): CheckinMap => new Map(entries);
const run = (from: string, n: number, rec: CheckinRecord = done): Array<[string, CheckinRecord]> => Array.from({ length: n }, (_, i) => [addDays(from, i), rec]);
const none: PauseRange[] = [];

describe("calendar helpers", () => {
  it("numbers weekdays Monday=1 … Sunday=7", () => {
    expect(isoWeekday("2026-12-14")).toBe(1);
    expect(isoWeekday("2026-12-20")).toBe(7);
    expect(weekStart("2026-12-20")).toBe("2026-12-14");
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
  });
});

describe("dayState", () => {
  it("covers the states", () => {
    const c = map([["2026-12-15", done], ["2026-12-14", skip], ["2026-12-13", { status: "done", value: 3 }]]);
    const r = rule({ kind: "count", target: 8 });
    expect(dayState(r, c, none, "2026-12-17", TODAY)).toBe("future");
    expect(dayState(r, c, none, "2026-10-01", TODAY)).toBe("before");
    expect(dayState(r, c, none, "2026-12-14", TODAY)).toBe("skipped");
    expect(dayState(r, c, none, "2026-12-13", TODAY)).toBe("partial");
    expect(dayState(r, c, none, "2026-12-12", TODAY)).toBe("missed");
    expect(dayState(r, c, none, TODAY, TODAY)).toBe("pending");
  });

  it("treats unscheduled weekdays as off and flexible weekly days as off", () => {
    const mwf = rule({ scheduleType: "days", days: [1, 3, 5] });
    expect(dayState(mwf, map([]), none, "2026-12-15", TODAY)).toBe("off"); // Tuesday
    expect(dayState(mwf, map([]), none, "2026-12-14", TODAY)).toBe("missed"); // Monday
    expect(dayState(rule({ scheduleType: "weekly", timesPerWeek: 3 }), map([]), none, "2026-12-14", TODAY)).toBe("off");
  });

  it("pauses suppress misses but keep ticks", () => {
    const pauses: PauseRange[] = [{ from: "2026-12-10", to: "2026-12-12" }];
    expect(dayState(rule(), map([]), pauses, "2026-12-11", TODAY)).toBe("paused");
    expect(dayState(rule(), map([["2026-12-11", done]]), pauses, "2026-12-11", TODAY)).toBe("done");
  });
});

describe("daily streaks", () => {
  it("counts consecutive done days and ignores an unfinished today", () => {
    const c = map(run("2026-12-10", 6)); // 10..15 done, today pending
    expect(computeStreak(rule(), c, none, TODAY)).toEqual({ current: 6, best: 6, unit: "day" });
  });

  it("includes today once it is done", () => {
    const c = map(run("2026-12-10", 7));
    expect(computeStreak(rule(), c, none, TODAY).current).toBe(7);
  });

  it("a missed day breaks the streak but best is kept", () => {
    const c = map([...run("2026-12-01", 5), ...run("2026-12-08", 3)]); // gap on 6th and 7th
    const s = computeStreak(rule(), c, none, "2026-12-10");
    expect(s.best).toBe(5);
    expect(s.current).toBe(3);
  });

  it("rest days do not break a streak or add to it", () => {
    const c = map([...run("2026-12-10", 2), ["2026-12-12", skip], ...run("2026-12-13", 3)]);
    expect(computeStreak(rule(), c, none, TODAY).current).toBe(5);
  });

  it("paused days do not break a streak", () => {
    const c = map([...run("2026-12-08", 2), ...run("2026-12-13", 3)]);
    const s = computeStreak(rule(), c, [{ from: "2026-12-10", to: "2026-12-12" }], TODAY);
    expect(s.current).toBe(5);
  });

  it("weekday habits only look at scheduled days", () => {
    // Mon/Wed/Fri; Mon 14 and Wed 16 done, Fri 11 done, Wed 9 done, Mon 7 done.
    const c = map([["2026-12-07", done], ["2026-12-09", done], ["2026-12-11", done], ["2026-12-14", done], ["2026-12-16", done]]);
    expect(computeStreak(rule({ scheduleType: "days", days: [1, 3, 5], startDate: "2026-12-07" }), c, none, TODAY).current).toBe(5);
  });

  it("a partial count day in the past breaks the streak", () => {
    const r = rule({ kind: "count", target: 8 });
    const c = map([["2026-12-13", { status: "done", value: 8 }], ["2026-12-14", { status: "done", value: 5 }], ["2026-12-15", { status: "done", value: 8 }]]);
    expect(computeStreak(r, c, none, TODAY)).toMatchObject({ current: 1, best: 1 });
  });

  it("is zero before the habit starts", () => {
    expect(computeStreak(rule({ startDate: "2026-12-20" }), map([]), none, TODAY)).toEqual({ current: 0, best: 0, unit: "day" });
  });
});

describe("weekly habits", () => {
  const r = rule({ scheduleType: "weekly", timesPerWeek: 3, startDate: "2026-11-30" });
  it("counts weeks that hit the target and does not break on the week in progress", () => {
    // Week of 30 Nov: 3 ticks. Week of 7 Dec: 3 ticks. Current week (14 Dec): 1 tick so far.
    const c = map([["2026-11-30", done], ["2026-12-01", done], ["2026-12-03", done], ["2026-12-07", done], ["2026-12-09", done], ["2026-12-11", done], ["2026-12-14", done]]);
    expect(computeStreak(r, c, none, TODAY)).toEqual({ current: 2, best: 2, unit: "week" });
    expect(weekProgress(r, c, none, TODAY)).toEqual({ done: 1, target: 3 });
  });

  it("a missed week resets the run", () => {
    const c = map([["2026-11-30", done], ["2026-12-01", done], ["2026-12-03", done], ["2026-12-07", done], ["2026-12-14", done], ["2026-12-15", done], ["2026-12-16", done]]);
    expect(computeStreak(r, c, none, TODAY)).toEqual({ current: 1, best: 1, unit: "week" });
  });

  it("is not due once the weekly target is met, unless already ticked today", () => {
    const met = map([["2026-12-14", done], ["2026-12-15", done], ["2026-12-16", done]]);
    expect(isDueToday(r, met, none, TODAY)).toBe(true); // ticked today
    expect(isDueToday(r, map([["2026-12-14", done], ["2026-12-15", done]]), none, TODAY)).toBe(true);
    expect(isDueToday(r, map([["2026-12-14", done], ["2026-12-15", done], ["2026-12-16", skip]]), none, TODAY)).toBe(false);
  });
});

describe("completion rate", () => {
  it("ignores today when pending and rest days", () => {
    const c = map([...run("2026-12-09", 3), ["2026-12-12", skip], ["2026-12-13", done]]);
    // window 7 days: 10..16 -> 10 done, 11 done, 12 skip, 13 done, 14 missed, 15 missed, 16 pending => 3 / 5
    expect(completionRate(rule(), c, none, TODAY, 7)).toBeCloseTo(3 / 5);
  });
  it("is null when nothing was due", () => {
    expect(completionRate(rule({ startDate: "2026-12-16" }), map([]), none, TODAY, 7)).toBeNull();
  });
  it("recentDays returns oldest-first ending today", () => {
    const d = recentDays(rule(), map([[TODAY, done]]), none, TODAY, 3);
    expect(d.map((x) => x.state)).toEqual(["missed", "missed", "done"]);
    expect(d[2]!.date).toBe(TODAY);
  });
});

describe("habit schemas", () => {
  it("normalises a check habit and weekday lists", () => {
    const h = habitCreate.parse({ name: " Stretch ", kind: "check", target: 5, unit: "reps", scheduleType: "days", days: [5, 1, 1, 3] });
    expect(h).toMatchObject({ name: "Stretch", target: 1, unit: null, days: [1, 3, 5], timesPerWeek: 7 });
  });
  it("requires days for a weekday schedule", () => {
    expect(habitCreate.safeParse({ name: "x", scheduleType: "days", days: [] }).success).toBe(false);
  });
  it("forces auto habits to a daily yes/no", () => {
    expect(habitCreate.parse({ name: "No-spend", autoSource: "no_spend", kind: "count", target: 4, scheduleType: "weekly" })).toMatchObject({ kind: "check", target: 1, scheduleType: "daily" });
  });
});

describe("habit quick add", () => {
  const habits = [
    { id: "w", name: "Drink water", kind: "count" as const, target: 8 },
    { id: "m", name: "Meditate", kind: "check" as const, target: 1 },
    { id: "r", name: "Read 20 pages", kind: "count" as const, target: 20 },
    { id: "s", name: "Sleep by 11 pm", kind: "check" as const, target: 1 },
  ];
  it("matches by name with a count", () => {
    expect(parseHabitQuickAdd("water 2", habits, TODAY)).toMatchObject({ habitId: "w", amount: 2, skip: false, date: TODAY });
    expect(parseHabitQuickAdd("drank 3 glasses water", habits, TODAY)).toMatchObject({ habitId: "w", amount: 3 });
  });
  it("handles verb forms, skip and yesterday", () => {
    expect(parseHabitQuickAdd("meditated", habits, TODAY)).toMatchObject({ habitId: "m", amount: 1 });
    expect(parseHabitQuickAdd("skip reading", habits, TODAY)).toMatchObject({ habitId: "r", skip: true });
    expect(parseHabitQuickAdd("read 15 pages yesterday", habits, TODAY)).toMatchObject({ habitId: "r", amount: 15, date: "2026-12-15" });
    expect(parseHabitQuickAdd("sleep", habits, TODAY)).toMatchObject({ habitId: "s" });
  });
  it("never claims money entries", () => {
    expect(parseHabitQuickAdd("450 swiggy dinner", habits, TODAY)).toBeNull();
    expect(parseHabitQuickAdd("₹300 water bottle", habits, TODAY)).toBeNull();
    expect(parseHabitQuickAdd("water 200 rs", habits, TODAY)).toBeNull();
    expect(parseHabitQuickAdd("salary 85000", habits, TODAY)).toBeNull();
  });
});

describe("habit update schema", () => {
  it("only contains what was sent (no defaults overwrite untouched fields)", async () => {
    const { habitUpdate } = await import("./schemas");
    expect(habitUpdate.parse({ name: "Water", archived: true })).toEqual({ name: "Water", archived: true });
    expect(habitUpdate.parse({})).toEqual({});
    expect(habitUpdate.safeParse({ scheduleType: "days", days: [] }).success).toBe(false);
  });
});

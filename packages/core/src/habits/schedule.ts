/**
 * Pure habit maths: which days a habit is due, what each day looks like, and
 * streaks. Dates are local calendar dates ("YYYY-MM-DD") in the user's time
 * zone, like everywhere else in the domain.
 */
import { addDays, daysBetween, fromISODate, type ISODate } from "../dates";
import type { CheckinMap, DayState, HabitDayDTO, HabitRule, PauseRange, Streak } from "./types";

/** 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: ISODate): number {
  const d = fromISODate(date).getDay();
  return d === 0 ? 7 : d;
}

/** The Monday of the week containing `date`. */
export function weekStart(date: ISODate): ISODate {
  return addDays(date, -(isoWeekday(date) - 1));
}

export function isPaused(pauses: readonly PauseRange[], date: ISODate): boolean {
  return pauses.some((p) => date >= p.from && (p.to === null || date <= p.to));
}

/** Is the habit scheduled on this weekday? Weekly habits are flexible: any day counts. */
export function isScheduledOn(rule: Pick<HabitRule, "scheduleType" | "days">, date: ISODate): boolean {
  if (rule.scheduleType !== "days") return true;
  return rule.days.includes(isoWeekday(date));
}

export function dayState(rule: HabitRule, checkins: CheckinMap, pauses: readonly PauseRange[], date: ISODate, today: ISODate): DayState {
  if (date > today) return "future";
  if (date < rule.startDate) return "before";
  const rec = checkins.get(date);
  if (rec?.status === "skipped") return "skipped";
  if (rec && rec.value >= rule.target) return "done";
  if (isPaused(pauses, date)) return "paused";
  if (rec && rec.value > 0) return "partial";
  if (rule.scheduleType === "weekly") return date === today ? "pending" : "off";
  if (!isScheduledOn(rule, date)) return "off";
  return date === today ? "pending" : "missed";
}

/** Days ending at `end`, oldest first. */
export function recentDays(rule: HabitRule, checkins: CheckinMap, pauses: readonly PauseRange[], end: ISODate, count: number): HabitDayDTO[] {
  const out: HabitDayDTO[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    out.push({ date, state: dayState(rule, checkins, pauses, date, end), value: checkins.get(date)?.value ?? 0 });
  }
  return out;
}

interface WeekTally {
  done: number;
  required: number;
  neutral: boolean;
}

/** How a calendar week (Mon–Sun, clipped to the habit's life and to today) is going. */
function tallyWeek(rule: HabitRule, checkins: CheckinMap, pauses: readonly PauseRange[], monday: ISODate, today: ISODate): WeekTally {
  let done = 0;
  let skipped = 0;
  let paused = 0;
  let available = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    if (d < rule.startDate) continue;
    available++;
    const s = dayState(rule, checkins, pauses, d, today);
    if (s === "done") done++;
    else if (s === "skipped") skipped++;
    else if (s === "paused") paused++;
  }
  const usable = available - skipped - paused;
  return { done, required: Math.max(1, Math.min(rule.timesPerWeek, usable)), neutral: usable <= 0 };
}

/** Progress for the calendar week containing `today` (weekly habits only). */
export function weekProgress(rule: HabitRule, checkins: CheckinMap, pauses: readonly PauseRange[], today: ISODate): { done: number; target: number } {
  const t = tallyWeek(rule, checkins, pauses, weekStart(today), today);
  return { done: t.done, target: rule.timesPerWeek };
}

/**
 * Current and best streak.
 *
 * Daily and weekday habits count consecutive due days that were done. Rest
 * days (skipped), unscheduled days, paused days and today-not-yet-done never
 * break a streak; a missed day does.
 *
 * "N times a week" habits count consecutive weeks that hit their target. The
 * current week never breaks the streak while it is still in progress.
 */
export function computeStreak(rule: HabitRule, checkins: CheckinMap, pauses: readonly PauseRange[], today: ISODate): Streak {
  if (rule.startDate > today) return { current: 0, best: 0, unit: rule.scheduleType === "weekly" ? "week" : "day" };

  if (rule.scheduleType === "weekly") {
    let run = 0;
    let best = 0;
    const currentMonday = weekStart(today);
    for (let monday = weekStart(rule.startDate); monday <= currentMonday; monday = addDays(monday, 7)) {
      const w = tallyWeek(rule, checkins, pauses, monday, today);
      if (w.neutral) continue;
      if (w.done >= w.required) {
        run++;
        best = Math.max(best, run);
      } else if (monday !== currentMonday) {
        run = 0;
      }
    }
    return { current: run, best, unit: "week" };
  }

  let run = 0;
  let best = 0;
  const span = daysBetween(rule.startDate, today);
  for (let i = 0; i <= span; i++) {
    const d = addDays(rule.startDate, i);
    const s = dayState(rule, checkins, pauses, d, today);
    if (s === "done") {
      run++;
      best = Math.max(best, run);
    } else if (s === "missed" || (s === "partial" && d < today)) {
      run = 0;
    }
  }
  return { current: run, best, unit: "day" };
}

/**
 * Completion rate over the last `windowDays` days ending today, 0..1, or null
 * when nothing was due. Today only counts once it is done, so an unfinished
 * day does not drag the rate down.
 */
export function completionRate(rule: HabitRule, checkins: CheckinMap, pauses: readonly PauseRange[], today: ISODate, windowDays: number): number | null {
  const from = addDays(today, -(windowDays - 1));
  if (rule.scheduleType === "weekly") {
    let done = 0;
    let activeDays = 0;
    for (let i = 0; i < windowDays; i++) {
      const d = addDays(from, i);
      const s = dayState(rule, checkins, pauses, d, today);
      if (s === "before" || s === "paused" || s === "skipped" || s === "future") continue;
      activeDays++;
      if (s === "done") done++;
    }
    if (activeDays === 0) return null;
    const expected = rule.timesPerWeek * (activeDays / 7);
    return Math.min(1, done / Math.max(expected, 1e-9));
  }
  let done = 0;
  let due = 0;
  for (let i = 0; i < windowDays; i++) {
    const d = addDays(from, i);
    const s = dayState(rule, checkins, pauses, d, today);
    if (s === "done") {
      done++;
      due++;
    } else if (s === "missed" || s === "partial") {
      due++;
    }
  }
  return due === 0 ? null : done / due;
}

export function totalDone(rule: HabitRule, checkins: CheckinMap, today: ISODate): number {
  let n = 0;
  for (const [date, rec] of checkins) if (date <= today && date >= rule.startDate && rec.status === "done" && rec.value >= rule.target) n++;
  return n;
}

/** Is the habit due today, and (for weekly habits) is this week's target still open? */
export function isDueToday(rule: HabitRule, checkins: CheckinMap, pauses: readonly PauseRange[], today: ISODate): boolean {
  if (rule.startDate > today || isPaused(pauses, today)) return false;
  const rec = checkins.get(today);
  if (rec?.status === "skipped") return false;
  if (rule.scheduleType === "weekly") {
    const done = rec && rec.value >= rule.target;
    return done || weekProgress(rule, checkins, pauses, today).done < rule.timesPerWeek;
  }
  return isScheduledOn(rule, today);
}

/**
 * Sample habits and about two months of believable history, generated from a
 * fixed seed. Shared by the API's "Explore with sample data" and the hosted demo.
 */
import { addDays, daysBetween } from "../dates";
import { isoWeekday } from "./schedule";
import type { HabitColor, HabitKind, HabitScheduleType } from "./types";

export interface DemoHabit {
  name: string;
  icon: string;
  color: HabitColor;
  kind: HabitKind;
  target: number;
  unit: string | null;
  scheduleType: HabitScheduleType;
  days: number[];
  timesPerWeek: number;
  autoSource: "no_spend" | null;
  checkins: Array<{ date: string; value: number }>;
}

function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** `chance`: odds of a tick on a normal day. `streakDays`: shapes the current streak (today is left open). */
const DEFS = [
  { name: "Meditate", icon: "brain", color: "violet", kind: "check", target: 1, unit: null, scheduleType: "daily", days: [], timesPerWeek: 7, chance: 0.88, streakDays: 12 },
  { name: "Drink water", icon: "droplets", color: "blue", kind: "count", target: 8, unit: "glasses", scheduleType: "daily", days: [], timesPerWeek: 7, chance: 0.8, streakDays: 5 },
  { name: "Walk 30 min", icon: "footprints", color: "green", kind: "check", target: 1, unit: null, scheduleType: "days", days: [1, 2, 3, 4, 5], timesPerWeek: 7, chance: 0.75, streakDays: 3 },
  { name: "Read 20 pages", icon: "book-open", color: "orange", kind: "count", target: 20, unit: "pages", scheduleType: "daily", days: [], timesPerWeek: 7, chance: 0.55, streakDays: 0 },
  { name: "Workout", icon: "dumbbell", color: "orange", kind: "check", target: 1, unit: null, scheduleType: "weekly", days: [], timesPerWeek: 4, chance: 0.5, streakDays: 0 },
] as const;

export const DEMO_HISTORY_DAYS = 60;

export function buildDemoHabits(today: string): { start: string; habits: DemoHabit[] } {
  const start = addDays(today, -DEMO_HISTORY_DAYS);
  const r = rng(20261218);
  const habits: DemoHabit[] = DEFS.map((d) => {
    const checkins: DemoHabit["checkins"] = [];
    for (let i = 0; i <= daysBetween(start, today); i++) {
      const date = addDays(start, i);
      const fromEnd = daysBetween(date, today);
      if (d.scheduleType === "days" && !(d.days as readonly number[]).includes(isoWeekday(date))) continue;
      const inStreak = d.streakDays > 0 && fromEnd >= 1 && fromEnd <= d.streakDays;
      const breakDay = d.streakDays > 0 && fromEnd === d.streakDays + 1;
      let tick = inStreak ? true : breakDay ? false : r() < d.chance;
      if (fromEnd === 0) tick = false;
      if (!tick) continue;
      const value = d.kind === "count" ? (inStreak || r() < 0.75 ? d.target : Math.max(1, Math.round(d.target * (0.5 + r() * 0.4)))) : 1;
      checkins.push({ date, value });
    }
    return { name: d.name, icon: d.icon, color: d.color, kind: d.kind, target: d.target, unit: d.unit, scheduleType: d.scheduleType, days: [...d.days], timesPerWeek: d.timesPerWeek, autoSource: null, checkins };
  });
  habits.push({ name: "No-spend day", icon: "piggy-bank", color: "green", kind: "check", target: 1, unit: null, scheduleType: "daily", days: [], timesPerWeek: 7, autoSource: "no_spend", checkins: [] });
  return { start, habits };
}

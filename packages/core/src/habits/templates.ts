import type { HabitAutoSource, HabitColor, HabitKind, HabitScheduleType } from "./types";

export interface HabitTemplate {
  key: string;
  name: string;
  icon: string;
  color: HabitColor;
  kind: HabitKind;
  target: number;
  unit: string | null;
  scheduleType: HabitScheduleType;
  days: number[];
  timesPerWeek: number;
  autoSource: HabitAutoSource | null;
}

const base = { days: [] as number[], timesPerWeek: 7, autoSource: null, scheduleType: "daily" as const };

/** One-tap starting points shown when creating a habit. */
export const HABIT_TEMPLATES: HabitTemplate[] = [
  { ...base, key: "water", name: "Drink water", icon: "droplets", color: "blue", kind: "count", target: 8, unit: "glasses" },
  { ...base, key: "walk", name: "Walk 30 min", icon: "footprints", color: "green", kind: "check", target: 1, unit: null },
  { ...base, key: "meditate", name: "Meditate", icon: "brain", color: "violet", kind: "check", target: 1, unit: null },
  { ...base, key: "read", name: "Read 20 pages", icon: "book-open", color: "orange", kind: "count", target: 20, unit: "pages" },
  { ...base, key: "workout", name: "Workout", icon: "dumbbell", color: "orange", kind: "check", target: 1, unit: null, scheduleType: "weekly", timesPerWeek: 4 },
  { ...base, key: "sleep", name: "Sleep by 11 pm", icon: "moon", color: "violet", kind: "check", target: 1, unit: null },
  { ...base, key: "nosugar", name: "No sugar", icon: "candy-off", color: "pink", kind: "check", target: 1, unit: null },
  { ...base, key: "journal", name: "Journal", icon: "pen-line", color: "teal", kind: "check", target: 1, unit: null },
  { ...base, key: "nospend", name: "No-spend day", icon: "piggy-bank", color: "green", kind: "check", target: 1, unit: null, autoSource: "no_spend" },
];

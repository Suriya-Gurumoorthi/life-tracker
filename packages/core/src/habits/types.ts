import type { ISODate } from "../dates";

export type HabitKind = "check" | "count";
export type HabitScheduleType = "daily" | "days" | "weekly";
export type HabitColor = "orange" | "green" | "blue" | "violet" | "pink" | "teal";
export type HabitAutoSource = "no_spend";

/**
 * What a single calendar day looks like for a habit.
 * - done / partial: ticked fully, or a count habit short of its target
 * - skipped: a deliberate rest day (never breaks a streak)
 * - missed: due, in the past, not done
 * - pending: today, not done yet (never breaks a streak)
 * - off: not scheduled that day, or a flexible weekly habit with nothing logged
 * - paused / before / future: outside the habit's active life
 */
export type DayState = "done" | "partial" | "skipped" | "missed" | "pending" | "off" | "paused" | "future" | "before";

/** The parts of a habit the schedule and streak maths need. */
export interface HabitRule {
  kind: HabitKind;
  /** 1 for check habits; the daily goal for count habits (e.g. 8 glasses). */
  target: number;
  scheduleType: HabitScheduleType;
  /** ISO weekdays (1 = Monday … 7 = Sunday) for `days` schedules. */
  days: number[];
  /** For `weekly` schedules: how many times a week. */
  timesPerWeek: number;
  startDate: ISODate;
}

export interface CheckinRecord {
  status: "done" | "skipped";
  value: number;
}

export type CheckinMap = ReadonlyMap<ISODate, CheckinRecord>;

/** An inclusive pause. `to` null means still paused. */
export interface PauseRange {
  from: ISODate;
  to: ISODate | null;
}

export interface Streak {
  current: number;
  best: number;
  /** Days for daily / weekday habits, weeks for "N times a week" habits. */
  unit: "day" | "week";
}

export interface HabitDayDTO {
  date: ISODate;
  state: DayState;
  value: number;
}

export interface HabitDTO {
  id: string;
  name: string;
  icon: string;
  color: HabitColor;
  kind: HabitKind;
  target: number;
  unit: string | null;
  scheduleType: HabitScheduleType;
  days: number[];
  timesPerWeek: number;
  reminderTime: string | null;
  autoSource: HabitAutoSource | null;
  startDate: ISODate;
  archived: boolean;
  paused: boolean;
  sort: number;
  /** Today's status. */
  today: { state: DayState; value: number; dueToday: boolean };
  streak: Streak;
  /** The last seven days, oldest first, ending today. */
  week: HabitDayDTO[];
  /** For "N times a week" habits: progress this calendar week. */
  weekProgress: { done: number; target: number } | null;
  rate30: number | null;
}

export interface HabitsTodayDTO {
  today: ISODate;
  habits: HabitDTO[];
  summary: { done: number; due: number };
  hasDemo: boolean;
}

export interface HabitStatsDTO {
  rate7: number | null;
  rate30: number | null;
  rate90: number | null;
  totalDone: number;
  streak: Streak;
}

export interface HabitDetailDTO {
  habit: HabitDTO;
  /** 91 days ending today, oldest first. */
  days: HabitDayDTO[];
  stats: HabitStatsDTO;
}

export interface CheckinResult {
  habit: HabitDTO;
  /** What the day looked like before this change, so the web app can offer Undo. */
  before: { status: "done" | "skipped"; value: number } | null;
}

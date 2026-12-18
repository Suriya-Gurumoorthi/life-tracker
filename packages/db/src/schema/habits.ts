/**
 * Habits module tables. Check-ins are stored per local calendar date (in the
 * user's time zone), never as timestamps, so "today" is always unambiguous.
 */
import { sql } from "drizzle-orm";
import { boolean, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const habit = pgTable(
  "habit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    icon: text("icon").notNull().default("flame"),
    color: text("color").$type<"orange" | "green" | "blue" | "violet" | "pink" | "teal">().notNull().default("orange"),
    /** "check" = done / not done; "count" = a number toward a daily target (8 glasses). */
    kind: text("kind").$type<"check" | "count">().notNull().default("check"),
    target: integer("target").notNull().default(1),
    unit: text("unit"),
    scheduleType: text("schedule_type").$type<"daily" | "days" | "weekly">().notNull().default("daily"),
    /** ISO weekdays (1 = Monday … 7 = Sunday) for "days" schedules. */
    days: integer("days").array().notNull().default(sql`'{}'::integer[]`),
    timesPerWeek: integer("times_per_week").notNull().default(7),
    /** Local time "HH:MM" for the in-app reminder. */
    reminderTime: text("reminder_time"),
    /** Habits that tick themselves from other data, e.g. "no_spend" from transactions. */
    autoSource: text("auto_source").$type<"no_spend">(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    archived: boolean("archived").notNull().default(false),
    /** Created by "Explore with sample data", so it can be removed again. */
    demo: boolean("demo").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("habit_user").on(t.userId, t.archived, t.sort)],
);

export const habitCheckin = pgTable(
  "habit_checkin",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    habitId: uuid("habit_id").notNull().references(() => habit.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    /** "done" counts toward the streak; "skipped" is a rest day that never breaks it. */
    status: text("status").$type<"done" | "skipped">().notNull().default("done"),
    value: integer("value").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("habit_checkin_habit_date").on(t.habitId, t.date), index("habit_checkin_user_date").on(t.userId, t.date)],
);

/** Pause ranges: days inside one are never counted as missed. `to_date` null = still paused. */
export const habitPause = pgTable(
  "habit_pause",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    habitId: uuid("habit_id").notNull().references(() => habit.id, { onDelete: "cascade" }),
    fromDate: date("from_date", { mode: "string" }).notNull(),
    toDate: date("to_date", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("habit_pause_habit").on(t.habitId)],
);

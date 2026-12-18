import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const habitColor = z.enum(["orange", "green", "blue", "violet", "pink", "teal"]);

/** Field rules without defaults. Updates use these directly: a default would silently overwrite untouched fields on PATCH. */
const base = {
  name: z.string().trim().min(1, "Give it a name").max(60),
  icon: z.string().trim().min(1).max(30),
  color: habitColor,
  kind: z.enum(["check", "count"]),
  target: z.number().int().min(1).max(100_000),
  unit: z.string().trim().max(20).nullable(),
  scheduleType: z.enum(["daily", "days", "weekly"]),
  days: z.array(z.number().int().min(1).max(7)).max(7),
  timesPerWeek: z.number().int().min(1).max(7),
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM")
    .nullable(),
  autoSource: z.enum(["no_spend"]).nullable(),
};

const habitFields = {
  name: base.name,
  icon: base.icon.default("flame"),
  color: base.color.default("orange"),
  kind: base.kind.default("check"),
  target: base.target.default(1),
  unit: base.unit.default(null),
  scheduleType: base.scheduleType.default("daily"),
  days: base.days.default([]),
  timesPerWeek: base.timesPerWeek.default(7),
  reminderTime: base.reminderTime.default(null),
  autoSource: base.autoSource.default(null),
};

function normalise<T extends { kind: "check" | "count"; target: number; scheduleType: "daily" | "days" | "weekly"; days: number[]; timesPerWeek: number; autoSource: "no_spend" | null; unit: string | null }>(h: T): T {
  return {
    ...h,
    target: h.kind === "check" ? 1 : h.target,
    unit: h.kind === "check" ? null : h.unit || null,
    days: h.scheduleType === "days" ? [...new Set(h.days)].sort((a, b) => a - b) : [],
    timesPerWeek: h.scheduleType === "weekly" ? h.timesPerWeek : 7,
    // Auto-tracked habits are always a daily yes/no.
    ...(h.autoSource ? { kind: "check" as const, target: 1, unit: null, scheduleType: "daily" as const, days: [], timesPerWeek: 7 } : {}),
  };
}

export const habitCreate = z
  .object(habitFields)
  .refine((h) => h.scheduleType !== "days" || h.days.length > 0, { path: ["days"], message: "Pick at least one day" })
  .transform(normalise);

export const habitUpdate = z
  .object({ ...base, archived: z.boolean() })
  .omit({ autoSource: true })
  .partial()
  .refine((h) => h.scheduleType !== "days" || (h.days?.length ?? 0) > 0, { path: ["days"], message: "Pick at least one day" });

export const checkinRequest = z.object({
  /** Defaults to today. Cannot be in the future (the API checks against the user's clock). */
  date: isoDate.optional(),
  /** Absolute value for the day. 0 clears the check-in. Defaults to the habit's target (a full tick). */
  value: z.number().int().min(0).max(100_000).optional(),
  /** Mark the day as a deliberate rest day instead. */
  skip: z.boolean().optional(),
});

export const habitReorder = z.object({ ids: z.array(z.string().uuid()).min(1).max(200) });

export type HabitCreate = z.infer<typeof habitCreate>;
export type HabitUpdate = z.infer<typeof habitUpdate>;
export type CheckinRequest = z.infer<typeof checkinRequest>;

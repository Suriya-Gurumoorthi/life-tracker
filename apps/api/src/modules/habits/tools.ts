/**
 * Assistant tools for habits. They read through the same service as the UI, so
 * the assistant's streaks and rates always match the screens.
 */
import { z } from "zod";
import { defineTool } from "@life/ai";
import type { ToolContext } from "../types";
import { allHabitStats, listHabits } from "./service";

const fmtStreak = (n: number, unit: "day" | "week") => `${n} ${unit}${n === 1 ? "" : "s"}`;
const pct = (v: number | null) => (v === null ? "n/a" : `${Math.round(v * 100)}%`);

const none = z.object({});
const byName = z.object({ habit: z.string().optional().describe("Part of a habit's name. Omit for every habit.") });

export const habitTools = [
  defineTool<typeof none, ToolContext>({
    name: "habits_today",
    description: "Today's habit checklist: each habit's status today (done, not yet, rest day), progress for counters, and its current streak.",
    schema: none,
    handler: async (_args, { userId }) => {
      const { today, habits } = await listHabits(userId);
      return {
        date: today,
        habits: habits
          .filter((h) => !h.archived)
          .map((h) => ({
            name: h.name,
            status: h.paused ? "paused" : h.today.state === "done" ? "done" : h.today.state === "skipped" ? "rest day" : h.today.dueToday ? "not done yet" : "not scheduled today",
            ...(h.kind === "count" ? { progress: `${h.today.value}/${h.target}${h.unit ? ` ${h.unit}` : ""}` } : {}),
            ...(h.weekProgress ? { thisWeek: `${h.weekProgress.done}/${h.weekProgress.target}` } : {}),
            currentStreak: fmtStreak(h.streak.current, h.streak.unit),
          })),
      };
    },
  }),
  defineTool<typeof byName, ToolContext>({
    name: "habits_stats",
    description: "Consistency stats for one habit (by name) or all habits: completion rate over 7, 30 and 90 days, current and best streak. Use for 'how am I doing on X' or 'which habit am I slipping on'.",
    schema: byName,
    handler: async ({ habit }, { userId }) => {
      const { items } = await allHabitStats(userId);
      const q = habit?.trim().toLowerCase();
      const rows = items.filter((s) => !s.habit.archived && (!q || s.habit.name.toLowerCase().includes(q)));
      if (!rows.length) return { error: q ? `No habit matching "${habit}"` : "No habits yet" };
      return {
        habits: rows.map((s) => ({
          name: s.habit.name,
          last7Days: pct(s.stats.rate7),
          last30Days: pct(s.stats.rate30),
          last90Days: pct(s.stats.rate90),
          currentStreak: fmtStreak(s.stats.streak.current, s.stats.streak.unit),
          bestStreak: fmtStreak(s.stats.streak.best, s.stats.streak.unit),
          totalCompletions: s.stats.totalDone,
        })),
      };
    },
  }),
];

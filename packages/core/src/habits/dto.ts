/**
 * Turns a habit's rules and check-ins into the DTOs the screens render.
 * Pure, so the API and the in-browser demo build the exact same numbers.
 */
import {
  completionRate,
  computeStreak,
  dayState,
  isDueToday,
  recentDays,
  totalDone,
  weekProgress,
} from "./schedule";
import type { CheckinMap, HabitDetailDTO, HabitDTO, HabitRule, HabitStatsDTO, PauseRange } from "./types";

/** Everything about a habit except its history. */
export type HabitMeta = Omit<HabitDTO, "paused" | "today" | "streak" | "week" | "weekProgress" | "rate30">;

export const ruleOf = (h: Pick<HabitMeta, "kind" | "target" | "scheduleType" | "days" | "timesPerWeek" | "startDate">): HabitRule => ({
  kind: h.kind,
  target: h.target,
  scheduleType: h.scheduleType,
  days: h.days,
  timesPerWeek: h.timesPerWeek,
  startDate: h.startDate,
});

export function toHabitDTO(meta: HabitMeta, checkins: CheckinMap, pauses: PauseRange[], today: string): HabitDTO {
  const rule = ruleOf(meta);
  return {
    ...meta,
    paused: pauses.some((p) => p.to === null),
    today: { state: dayState(rule, checkins, pauses, today, today), value: checkins.get(today)?.value ?? 0, dueToday: isDueToday(rule, checkins, pauses, today) },
    streak: computeStreak(rule, checkins, pauses, today),
    week: recentDays(rule, checkins, pauses, today, 7),
    weekProgress: rule.scheduleType === "weekly" ? weekProgress(rule, checkins, pauses, today) : null,
    rate30: completionRate(rule, checkins, pauses, today, 30),
  };
}

export function habitStats(meta: HabitMeta, checkins: CheckinMap, pauses: PauseRange[], today: string): HabitStatsDTO {
  const rule = ruleOf(meta);
  return {
    rate7: completionRate(rule, checkins, pauses, today, 7),
    rate30: completionRate(rule, checkins, pauses, today, 30),
    rate90: completionRate(rule, checkins, pauses, today, 90),
    totalDone: totalDone(rule, checkins, today),
    streak: computeStreak(rule, checkins, pauses, today),
  };
}

export function toHabitDetail(meta: HabitMeta, checkins: CheckinMap, pauses: PauseRange[], today: string): HabitDetailDTO {
  return { habit: toHabitDTO(meta, checkins, pauses, today), days: recentDays(ruleOf(meta), checkins, pauses, today, 91), stats: habitStats(meta, checkins, pauses, today) };
}

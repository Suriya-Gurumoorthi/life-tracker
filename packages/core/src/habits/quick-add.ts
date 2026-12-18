import { addDays, type ISODate } from "../dates";

export interface QuickHabit {
  id: string;
  name: string;
  kind: "check" | "count";
  target: number;
}

export interface HabitQuickParse {
  habitId: string;
  habitName: string;
  /** Skip the day instead of ticking it. */
  skip: boolean;
  /** For count habits: how much to add (a number in the text, else 1). Check habits ignore it. */
  amount: number;
  date: ISODate;
}

const FILLER = new Set(["did", "done", "finished", "completed", "complete", "tick", "check", "checked", "had", "have", "drank", "ate", "took", "went", "for", "my", "the", "a", "an", "of", "today", "yesterday", "skip", "skipped", "rest", "off", "and", "i", "just", "glasses", "glass", "pages", "page", "min", "mins", "minutes", "km", "by", "pm", "am"]);

const tokens = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9.\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/** Light stemming so "walked"/"walking"/"walk" and "glasses"/"glass" line up. */
function stem(w: string): string {
  let s = w;
  if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("ed")) s = s.slice(0, -2);
  else if (s.length > 4 && s.endsWith("es")) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s") && !s.endsWith("ss")) s = s.slice(0, -1);
  return s.replace(/e$/, "");
}

/**
 * Understand "water 2", "meditated", "skip reading", "read 20 pages yesterday".
 * Returns null unless the text clearly names one of the user's habits, so
 * money quick-add (which starts with amounts and merchants) is never hijacked.
 */
export function parseHabitQuickAdd(text: string, habits: readonly QuickHabit[], today: ISODate): HabitQuickParse | null {
  const raw = text.trim();
  if (!raw || habits.length === 0) return null;
  if (/[₹]|\b(rs|inr|rupees?)\b/i.test(raw)) return null;

  const words = tokens(raw);
  const wordStems = new Set(words.filter((w) => !/^\d/.test(w)).map(stem));
  let best: { habit: QuickHabit; score: number; len: number } | null = null;
  for (const h of habits) {
    const nameStems = tokens(h.name)
      .filter((w) => !/^\d/.test(w) && !FILLER.has(w) && w.length > 1)
      .map(stem);
    if (!nameStems.length) continue;
    const hit = nameStems.filter((s) => wordStems.has(s)).length;
    if (!hit) continue;
    const score = hit / nameStems.length;
    if (score < 0.5) continue;
    if (!best || score > best.score || (score === best.score && nameStems.length > best.len)) best = { habit: h, score, len: nameStems.length };
  }
  if (!best) return null;

  const skip = words.some((w) => w === "skip" || w === "skipped" || w === "rest");
  const date = words.includes("yesterday") ? addDays(today, -1) : today;
  const num = raw.match(/(\d+)/);
  const amount = best.habit.kind === "count" && num ? Math.max(1, Number(num[1])) : 1;
  return { habitId: best.habit.id, habitName: best.habit.name, skip, amount, date };
}

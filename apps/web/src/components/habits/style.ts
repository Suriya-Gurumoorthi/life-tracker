import type { DayState, HabitColor } from "@life/core/habits";

/**
 * Static class names per habit colour (Tailwind needs to see them whole).
 * `tile` is the soft icon square, `solid` the filled mark, `text` coloured type.
 */
export const HABIT_COLORS: Record<HabitColor, { tile: string; solid: string; soft: string; text: string; ring: string }> = {
  orange: { tile: "bg-habit-soft text-habit", solid: "bg-habit", soft: "bg-habit/30", text: "text-habit", ring: "stroke-habit" },
  green: { tile: "bg-money-soft text-money-strong", solid: "bg-money", soft: "bg-money/30", text: "text-money-strong", ring: "stroke-money" },
  blue: { tile: "bg-[#e9f4fb] text-[#1d6fa3] dark:bg-[#0f2230] dark:text-[#6cb8e8]", solid: "bg-[#2f86c4] dark:bg-[#5aaee6]", soft: "bg-[#2f86c4]/30 dark:bg-[#5aaee6]/30", text: "text-[#1d6fa3] dark:text-[#6cb8e8]", ring: "stroke-[#2f86c4] dark:stroke-[#5aaee6]" },
  violet: { tile: "bg-[#f3edfb] text-[#7346c4] dark:bg-[#1f1733] dark:text-[#b195f0]", solid: "bg-[#7a52d6] dark:bg-[#a287ee]", soft: "bg-[#7a52d6]/30 dark:bg-[#a287ee]/30", text: "text-[#7346c4] dark:text-[#b195f0]", ring: "stroke-[#7a52d6] dark:stroke-[#a287ee]" },
  pink: { tile: "bg-[#fbecf3] text-[#b5386f] dark:bg-[#2d1220] dark:text-[#f08ab6]", solid: "bg-[#d2457f] dark:bg-[#ee7aa9]", soft: "bg-[#d2457f]/30 dark:bg-[#ee7aa9]/30", text: "text-[#b5386f] dark:text-[#f08ab6]", ring: "stroke-[#d2457f] dark:stroke-[#ee7aa9]" },
  teal: { tile: "bg-[#e8f6f4] text-[#13806f] dark:bg-[#0d2622] dark:text-[#5fd0bd]", solid: "bg-[#15907e] dark:bg-[#4cc4b0]", soft: "bg-[#15907e]/30 dark:bg-[#4cc4b0]/30", text: "text-[#13806f] dark:text-[#5fd0bd]", ring: "stroke-[#15907e] dark:stroke-[#4cc4b0]" },
};

export const HABIT_COLOR_KEYS = Object.keys(HABIT_COLORS) as HabitColor[];

export const HABIT_ICONS = ["flame", "droplets", "footprints", "brain", "book-open", "dumbbell", "moon", "candy-off", "pen-line", "piggy-bank", "sunrise", "pill", "heart-pulse", "coffee", "bike", "sparkles"];

/** Marks that carry meaning by shape as well as colour, so they work without colour vision. */
export function dotClass(state: DayState, color: HabitColor): string {
  const c = HABIT_COLORS[color];
  switch (state) {
    case "done":
      return c.solid;
    case "partial":
      return `${c.soft} ring-1 ring-inset ring-current ${c.text}`;
    case "skipped":
      return "border border-dashed border-text-3 bg-transparent";
    case "missed":
      return "bg-surface-3";
    case "paused":
      return "bg-surface-2 border border-border";
    case "pending":
      return "border border-border-strong bg-transparent";
    default:
      return "bg-transparent border border-border/60";
  }
}

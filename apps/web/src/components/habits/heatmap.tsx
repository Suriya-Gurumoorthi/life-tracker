"use client";
import { fromISODate } from "@life/core";
import type { HabitColor, HabitDayDTO } from "@life/core/habits";
import { useTranslations } from "next-intl";
import { shortDate, weekday } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dotClass } from "./style";

/**
 * 90 days of check-ins, one column per week (Mon–Sun). Each cell is a button
 * so past days can be fixed; its label says the date and what happened.
 */
export function HabitHeatmap({ days, color, onSelect, selected }: { days: HabitDayDTO[]; color: HabitColor; onSelect?: (d: HabitDayDTO) => void; selected?: string | null }) {
  const t = useTranslations("habits.day");
  if (!days.length) return null;
  const lead = (fromISODate(days[0]!.date).getDay() + 6) % 7;
  const cells: Array<HabitDayDTO | null> = [...Array(lead).fill(null), ...days];
  const weeks: Array<typeof cells> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  return (
    <div className="flex gap-[3px] overflow-x-auto pb-1">
      <div className="mr-1 grid grid-rows-7 gap-[3px] text-[10px] leading-none text-text-3" aria-hidden>
        {["M", "", "W", "", "F", "", "S"].map((d, i) => (
          <span key={i} className="flex h-4 items-center">
            {d}
          </span>
        ))}
      </div>
      {weeks.map((w, wi) => (
        <div key={wi} className="grid grid-rows-7 gap-[3px]">
          {Array.from({ length: 7 }, (_, di) => {
            const c = w[di];
            if (!c) return <span key={di} className="size-4" />;
            const label = `${weekday(c.date)}, ${shortDate(c.date)}: ${t(c.state)}`;
            return (
              <button
                key={di}
                type="button"
                title={label}
                aria-label={label}
                disabled={!onSelect || c.state === "future"}
                onClick={() => onSelect?.(c)}
                className={cn("size-4 rounded-[4px] transition-shadow enabled:hover:ring-2 enabled:hover:ring-text/40 disabled:cursor-default", dotClass(c.state, color), selected === c.date && "ring-2 ring-text ring-offset-1 ring-offset-surface")}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

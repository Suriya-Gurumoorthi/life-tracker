import type { HabitDTO } from "@life/core/habits";
import { useTranslations } from "next-intl";
import { weekday } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dotClass } from "./style";

/** The last seven days as small marks, today on the right. */
export function WeekDots({ habit, className }: { habit: Pick<HabitDTO, "week" | "color">; className?: string }) {
  const t = useTranslations("habits.day");
  return (
    <ul className={cn("flex items-center gap-1", className)} aria-label="Last 7 days">
      {habit.week.map((d) => (
        <li key={d.date} title={`${weekday(d.date)}: ${t(d.state)}`} className="flex flex-col items-center gap-0.5">
          <span className={cn("block size-3 rounded-full", dotClass(d.state, habit.color))} />
          <span className="sr-only">{`${weekday(d.date)}: ${t(d.state)}`}</span>
        </li>
      ))}
    </ul>
  );
}

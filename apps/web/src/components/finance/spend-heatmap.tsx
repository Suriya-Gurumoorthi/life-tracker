"use client";
import { fromISODate } from "@life/core";
import { useTranslations } from "next-intl";
import * as React from "react";
import { money, shortDate, weekday } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Sequential single-hue ramp (light → dark green). Step 0 is "no spend". */
const STEPS = ["bg-surface-3", "bg-money/20", "bg-money/40", "bg-money/65", "bg-money"];

/** Daily spending for the last weeks, one column per week (Mon–Sun). */
export function SpendHeatmap({ days }: { days: Array<{ date: string; spentMinor: number }> }) {
  const t = useTranslations("finance");
  const [hover, setHover] = React.useState<{ date: string; spentMinor: number } | null>(null);
  if (!days.length) return null;

  // Thresholds from the distribution of non-zero days (quartiles), so one big day doesn't flatten the rest.
  const sorted = days.map((d) => d.spentMinor).filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const step = (v: number) => (v <= 0 ? 0 : v <= cuts[0]! ? 1 : v <= cuts[1]! ? 2 : v <= cuts[2]! ? 3 : 4);

  // Pad the start so columns begin on Monday.
  const first = fromISODate(days[0]!.date).getDay();
  const lead = (first + 6) % 7;
  const cells: Array<{ date: string; spentMinor: number } | null> = [...Array(lead).fill(null), ...days];
  const weeks: Array<typeof cells> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const latest = days[days.length - 1]!;
  const shown = hover ?? latest;

  return (
    <div>
      <div className="flex gap-[3px] overflow-x-auto pb-1" onPointerLeave={() => setHover(null)}>
        <div className="mr-1 grid grid-rows-7 gap-[3px] text-[10px] leading-none text-text-3">
          {["M", "", "W", "", "F", "", "S"].map((d, i) => (
            <span key={i} className="flex h-[14px] items-center">
              {d}
            </span>
          ))}
        </div>
        {weeks.map((w, wi) => (
          <div key={wi} className="grid grid-rows-7 gap-[3px]">
            {Array.from({ length: 7 }, (_, di) => {
              const c = w[di];
              if (!c) return <span key={di} className="size-[14px]" />;
              return (
                <span
                  key={di}
                  role="img"
                  aria-label={`${shortDate(c.date)}: ${c.spentMinor ? money(c.spentMinor) : t("noSpendDay")}`}
                  onPointerEnter={() => setHover(c)}
                  className={cn("size-[14px] rounded-[3px] transition-shadow", STEPS[step(c.spentMinor)], hover?.date === c.date && "ring-2 ring-text/70 ring-offset-1 ring-offset-surface")}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-[12px] text-text-3">
        <span className="num" aria-live="polite">
          <span className="text-text-2">
            {weekday(shown.date)}, {shortDate(shown.date)}
          </span>{" "}
          · {shown.spentMinor ? money(shown.spentMinor) : t("noSpendDay")}
        </span>
        <span className="flex items-center gap-1">
          {t("less")}
          {STEPS.map((s) => (
            <span key={s} className={cn("size-[10px] rounded-[2px]", s)} />
          ))}
          {t("more")}
        </span>
      </div>
    </div>
  );
}

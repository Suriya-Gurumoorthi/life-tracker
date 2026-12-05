"use client";
import type { OverviewDTO } from "@life/core/finance";
import { CircleAlert, CircleCheck, CircleQuestionMark, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS = {
  healthy: { icon: CircleCheck, className: "bg-money-soft text-money-strong" },
  tight: { icon: TriangleAlert, className: "bg-warning-soft text-warning" },
  over: { icon: CircleAlert, className: "bg-negative-soft text-negative" },
} as const;

/** The headline number of the app: what you can spend today without touching bills, cards, goals or your buffer. */
export function SafeToSpendHero({ data, compact = false }: { data: OverviewDTO; compact?: boolean }) {
  const t = useTranslations("finance");
  const s = data.safeToSpend;
  const st = STATUS[s.status];
  const usedToday = s.safeTodayMinor + s.spentTodayMinor > 0 ? Math.min(1, s.spentTodayMinor / (s.safeTodayMinor + s.spentTodayMinor)) : 0;
  return (
    <div>
      <div className="flex items-center gap-2">
        <p className="text-[13px] font-medium text-text-2">{t("safeToSpend")}</p>
        <span className={cn("inline-flex h-5 items-center gap-1 rounded-full px-1.5 text-[11.5px] font-medium", st.className)}>
          <st.icon className="size-3" />
          {t(`status.${s.status}`)}
        </span>
        <Breakdown data={data} />
      </div>
      <p className={cn("num mt-2 font-semibold leading-none tracking-[-0.045em]", compact ? "text-[40px]" : "text-[48px] sm:text-[56px]", s.safeTodayMinor <= 0 && "text-negative")}>{money(Math.max(0, s.safeTodayMinor))}</p>
      <p className="mt-2.5 text-[13.5px] text-text-2">{t("perDayLeft", { amount: money(s.dailyAllowanceMinor), days: s.daysLeft })}</p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-3" role="presentation">
        <div className={cn("h-full rounded-full transition-[width] duration-500", s.status === "over" ? "bg-negative" : s.status === "tight" ? "bg-warning" : "bg-money")} style={{ width: `${Math.max(2, (1 - usedToday) * 100)}%` }} />
      </div>
    </div>
  );
}

function Breakdown({ data }: { data: OverviewDTO }) {
  const t = useTranslations("finance");
  const b = data.safeToSpend.breakdown;
  const rows: Array<[string, number, boolean]> = [
    [t("breakdown.liquid"), b.liquid, false],
    [t("breakdown.bills"), -b.bills, true],
    [t("breakdown.cards"), -b.cards, true],
    [t("breakdown.goals"), -b.goals, true],
    [t("breakdown.buffer"), -b.buffer, true],
  ];
  return (
    <Popover>
      <PopoverTrigger className="rounded-full p-0.5 text-text-3 transition-colors hover:text-text" aria-label={t("howCalculated")}>
        <CircleQuestionMark className="size-4" />
      </PopoverTrigger>
      <PopoverContent className="w-80 p-4" align="start">
        <p className="text-[13px] font-semibold">{t("howCalculated")}</p>
        <dl className="mt-3 space-y-2 text-[13px]">
          {rows.map(([label, v, minus]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-text-2">{label}</dt>
              <dd className="num">{minus ? `− ${money(Math.abs(v))}` : money(v)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t border-border pt-2 font-medium">
            <dt>{t("breakdown.available")}</dt>
            <dd className="num">{money(data.safeToSpend.availableMinor)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[12px] leading-relaxed text-text-3">{t("perDayLeft", { amount: money(data.safeToSpend.dailyAllowanceMinor), days: data.safeToSpend.daysLeft })}</p>
      </PopoverContent>
    </Popover>
  );
}

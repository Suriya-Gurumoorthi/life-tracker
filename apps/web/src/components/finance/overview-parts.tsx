"use client";
import type { CategorySpend, OverviewDTO, UpcomingItem } from "@life/core/finance";
import { CalendarClock, CreditCard, Landmark, Repeat, TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { CategoryIcon } from "@/components/icon";
import { Meter } from "@/components/ui/misc";
import { money, percent, relativeDay } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Amount } from "./amount";

const UPCOMING_ICON = { bill: CalendarClock, subscription: Repeat, card: CreditCard, emi: Landmark, income: TrendingUp } as const;

export function UpcomingList({ items, today, limit = 6, emptyText }: { items: UpcomingItem[]; today: string; limit?: number; emptyText: string }) {
  if (!items.length) return <p className="py-6 text-center text-[13px] text-text-3">{emptyText}</p>;
  return (
    <ul className="-mx-2 space-y-0.5">
      {items.slice(0, limit).map((u) => {
        const I = UPCOMING_ICON[u.kind];
        const soon = u.dueDate <= today;
        return (
          <li key={u.id} className="flex items-center gap-3 rounded-lg px-2 py-2">
            <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", u.kind === "income" ? "bg-money-soft text-money-strong" : "bg-surface-2 text-text-2")}>
              <I className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium leading-tight">{u.label}</span>
              <span className={cn("text-[12.5px]", soon ? "font-medium text-warning" : "text-text-3")}>{relativeDay(u.dueDate, today)}</span>
            </span>
            <Amount minor={u.kind === "income" ? Math.abs(u.amountMinor) : -Math.abs(u.amountMinor)} className="text-[14px]" />
          </li>
        );
      })}
    </ul>
  );
}

/** Category spend with budget meters and change vs last cycle. Bars share one scale. */
export function CategoryBreakdown({ categories, total, dayFraction }: { categories: CategorySpend[]; total: number; dayFraction: number }) {
  const max = Math.max(1, ...categories.map((c) => Math.max(c.spentMinor, c.budgetMinor ?? 0)));
  return (
    <ul className="space-y-3.5">
      {categories.slice(0, 8).map((c) => {
        const over = c.budgetMinor != null && c.spentMinor > c.budgetMinor;
        const delta = c.previousMinor > 0 ? (c.spentMinor - c.previousMinor) / c.previousMinor : null;
        return (
          <li key={c.categoryId ?? c.name} className="flex items-center gap-3">
            <CategoryIcon icon={c.icon} group={c.group} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-[13.5px] font-medium">{c.name}</span>
                <span className="num shrink-0 text-[13.5px] font-medium">{money(c.spentMinor)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <Meter
                  value={c.spentMinor}
                  max={c.budgetMinor ?? max}
                  marker={c.budgetMinor != null ? c.budgetMinor * dayFraction : undefined}
                  tone={over ? "negative" : c.budgetMinor != null && c.spentMinor > c.budgetMinor * dayFraction ? "warning" : "money"}
                  className="flex-1"
                />
                <span className="num w-[88px] shrink-0 text-right text-[11.5px] text-text-3">
                  {c.budgetMinor != null ? `of ${money(c.budgetMinor, { compact: true })}` : total ? percent(c.spentMinor / total) : ""}
                </span>
              </div>
              {delta !== null && Math.abs(delta) >= 0.25 && c.spentMinor > 50000 && (
                <p className={cn("mt-1 text-[11.5px]", delta > 0 ? "text-negative" : "text-positive")}>
                  {delta > 0 ? "▲" : "▼"} {percent(Math.abs(delta))} vs last cycle
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function StatBlock({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "positive" | "negative" }) {
  return (
    <div>
      <p className="text-[12.5px] text-text-2">{label}</p>
      <p className={cn("num mt-1 text-[20px] font-semibold tracking-[-0.025em]", tone === "negative" && "text-negative")}>{value}</p>
      {sub && <p className="mt-0.5 text-[12px] text-text-3">{sub}</p>}
    </div>
  );
}

export function spendDelta(o: OverviewDTO) {
  const prev = o.previousCycleSpendToDateMinor;
  if (!prev) return null;
  return (o.cycleSpendMinor - prev) / prev;
}

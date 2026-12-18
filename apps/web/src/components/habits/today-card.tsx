"use client";
import { ArrowRight, Flame } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { useHabits } from "@/lib/queries";
import { HabitRow } from "./habit-row";
import { ProgressRing } from "./progress-ring";

/** Today's habits on the home screen: tick them right here. */
export function HabitsTodayCard() {
  const t = useTranslations("habits");
  const { data, isLoading } = useHabits();
  if (isLoading) return <Skeleton className="h-40 rounded-xl md:col-span-2" />;
  const due = (data?.habits ?? []).filter((h) => !h.archived && !h.paused && h.today.dueToday);
  if (!data || data.habits.filter((h) => !h.archived).length === 0) {
    return (
      <Link href="/habits" className="flex items-center gap-3 rounded-xl border border-dashed border-border-strong bg-surface p-4 text-[13.5px] shadow-sm transition-colors hover:border-habit md:col-span-2">
        <span className="grid size-9 place-items-center rounded-lg bg-habit-soft text-habit">
          <Flame className="size-[18px]" />
        </span>
        <span className="flex-1 font-medium">{t("card.none")}</span>
        <ArrowRight className="size-4 text-text-3" />
      </Link>
    );
  }
  const open = due.filter((h) => h.today.state !== "done" && h.today.state !== "skipped");
  // Open habits first, finished ones after, capped so the card stays short.
  const shown = [...open, ...due.filter((h) => !open.includes(h))].slice(0, 6);
  return (
    <Card className="md:col-span-2">
      <CardHeader
        title={t("card.title")}
        description={data.summary.due ? t("summary", data.summary) : t("summaryNone")}
        action={
          <Link href="/habits" className="inline-flex items-center gap-1 text-[13px] font-medium text-text-2 hover:text-text">
            {t("card.open")}
            <ArrowRight className="size-3.5" />
          </Link>
        }
      />
      <CardBody className="px-5 pb-3">
        {due.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-text-3">{t("summaryNone")}</p>
        ) : (
          <div className="flex items-start gap-4">
            <ProgressRing done={data.summary.done} due={data.summary.due} className="mt-1 hidden sm:grid" label={t("summary", data.summary)} />
            <div className="min-w-0 flex-1 divide-y divide-border">
              {shown.map((h) => (
                <HabitRow key={h.id} habit={h} compact />
              ))}
              {due.length > shown.length && <p className="pt-2 text-[12.5px] text-text-3">+{due.length - shown.length}</p>}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

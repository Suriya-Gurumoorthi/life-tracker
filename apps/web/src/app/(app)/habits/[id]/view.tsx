"use client";
import type { HabitDayDTO, HabitDTO } from "@life/core/habits";
import { ArrowLeft, Check, Flame, Minus, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { HabitDialog } from "@/components/habits/habit-dialog";
import { scheduleText, useStreakText } from "@/components/habits/habit-row";
import { HabitHeatmap } from "@/components/habits/heatmap";
import { HABIT_COLORS } from "@/components/habits/style";
import { useHabitCheckin } from "@/components/habits/use-checkin";
import { Icon } from "@/components/icon";
import { Page } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { ApiError } from "@/lib/api";
import { shortDate, weekday } from "@/lib/format";
import { useHabit } from "@/lib/queries";
import { cn } from "@/lib/utils";

const pct = (v: number | null) => (v === null ? "–" : `${Math.round(v * 100)}%`);

export function HabitDetailView({ id }: { id: string }) {
  const t = useTranslations("habits");
  const td = useTranslations("habits.detail");
  const router = useRouter();
  const { data, isLoading, error } = useHabit(id);
  const streakText = useStreakText();
  const [edit, setEdit] = React.useState(false);
  const [day, setDay] = React.useState<HabitDayDTO | null>(null);

  if (error instanceof ApiError && error.status === 404) {
    return (
      <Page>
        <Card>
          <EmptyState title="Habit not found" action={<Button onClick={() => router.push("/habits")}>{td("back")}</Button>} />
        </Card>
      </Page>
    );
  }
  if (isLoading || !data) {
    return (
      <Page>
        <Skeleton className="mb-6 h-10 w-64" />
        <Skeleton className="h-64 rounded-xl" />
      </Page>
    );
  }
  const { habit: h, days, stats } = data;
  const color = HABIT_COLORS[h.color];
  const bestUnit = h.streak.unit;

  return (
    <Page>
      <Link href="/habits" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-text-2 hover:text-text">
        <ArrowLeft className="size-4" />
        {td("back")}
      </Link>
      <div className="mb-6 flex items-start gap-4">
        <span className={cn("grid size-14 shrink-0 place-items-center rounded-2xl", color.tile)}>
          <Icon name={h.icon} className="size-7" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.025em] sm:text-[24px]">{h.name}</h1>
          <p className="mt-1 text-[13.5px] text-text-2">
            {scheduleText(h, t)}
            {h.kind === "count" && ` · ${h.target}${h.unit ? ` ${h.unit}` : ""} a day`}
            {h.paused && ` · ${t("paused")}`}
            {h.archived && ` · ${t("archived")}`}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setEdit(true)}>
          <Pencil />
          {t("edit")}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={td("current")} value={streakText(h)} icon={<Flame className={cn("size-4", color.text)} />} />
        <Stat label={td("best")} value={bestUnit === "week" ? t("streakWeek", { n: stats.streak.best }) : t("streakDay", { n: stats.streak.best })} />
        <Stat label={td("rate30")} value={pct(stats.rate30)} />
        <Stat label={td("total")} value={String(stats.totalDone)} />
      </div>

      <Card className="mt-6">
        <CardHeader title={td("last90")} description={h.autoSource ? t("autoNote") : td("backfill")} />
        <div className="px-5 pb-5">
          <HabitHeatmap days={days} color={h.color} selected={day?.date} onSelect={h.autoSource ? undefined : setDay} />
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-text-3">
            {(["done", "partial", "skipped", "missed"] as const).map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <span className={cn("size-3 rounded-[3px]", s === "done" ? color.solid : s === "partial" ? color.soft : s === "skipped" ? "border border-dashed border-text-3" : "bg-surface-3")} />
                {t(`day.${s}`)}
              </span>
            ))}
          </div>
        </div>
      </Card>

      <Card className="mt-4">
        <CardHeader title={td("completion")} />
        <div className="grid grid-cols-3 divide-x divide-border px-1 pb-5">
          {[
            [td("rate7"), stats.rate7],
            [td("rate30"), stats.rate30],
            [td("rate90"), stats.rate90],
          ].map(([label, v]) => (
            <div key={String(label)} className="px-4 text-center">
              <p className="num text-[26px] font-semibold tracking-[-0.03em]">{pct(v as number | null)}</p>
              <p className="mt-0.5 text-[12.5px] text-text-3">{label as string}</p>
            </div>
          ))}
        </div>
      </Card>

      <HabitDialog open={edit} habit={h} onOpenChange={setEdit} />
      <DayDialog habit={h} day={day} onClose={() => setDay(null)} />
    </Page>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <p className="flex items-center gap-1.5 text-[12.5px] text-text-3">
        {icon}
        {label}
      </p>
      <p className="num mt-1.5 text-[20px] font-semibold leading-none tracking-[-0.02em]">{value}</p>
    </Card>
  );
}

/** Fix a past day: mark done, set a count, make it a rest day, or clear it. */
function DayDialog({ habit: h, day, onClose }: { habit: HabitDTO; day: HabitDayDTO | null; onClose: () => void }) {
  const t = useTranslations("habits");
  const td = useTranslations("habits.detail");
  const tc = useTranslations("common");
  const { apply, pending } = useHabitCheckin();
  const [value, setValue] = React.useState(1);
  React.useEffect(() => {
    if (day) setValue(day.value || h.target);
  }, [day, h.target]);
  if (!day) return <Dialog open={false} onOpenChange={onClose} />;

  const run = async (req: Parameters<typeof apply>[1]) => {
    await apply(h, { ...req, date: day.date }, { toast: true });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={`${weekday(day.date)}, ${shortDate(day.date)}`}
        description={t(`day.${day.state}`)}
        footer={
          <Button variant="secondary" onClick={onClose}>
            {tc("cancel")}
          </Button>
        }
      >
        <div className="grid gap-2">
          {h.kind === "count" ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="icon" aria-label={t("decrease")} onClick={() => setValue((v) => Math.max(0, v - 1))}>
                <Minus />
              </Button>
              <span className="num min-w-16 text-center text-[18px] font-semibold">
                {value}
                {h.unit ? <span className="ml-1 text-[13px] font-normal text-text-3">{h.unit}</span> : null}
              </span>
              <Button variant="secondary" size="icon" aria-label={t("increase")} onClick={() => setValue((v) => v + 1)}>
                <Plus />
              </Button>
              <Button variant="accent" className="ml-auto" loading={pending} onClick={() => run({ value })}>
                {tc("save")}
              </Button>
            </div>
          ) : (
            <Button variant="accent" loading={pending} onClick={() => run({ value: 1 })}>
              <Check />
              {t("day.done")}
            </Button>
          )}
          <Button variant="secondary" disabled={pending} onClick={() => run({ skip: true })}>
            {t("skip")}
          </Button>
          <Button variant="ghost" disabled={pending} onClick={() => run({ value: 0 })}>
            {td("clear")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

"use client";
import { MODULES, addDays, todayIn } from "@life/core";
import { ArrowRight, Plus, Sparkles, Tag } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { HabitsTodayCard } from "@/components/habits/today-card";
import { UpcomingList } from "@/components/finance/overview-parts";
import { SafeToSpendHero } from "@/components/finance/safe-to-spend";
import { TransactionRow } from "@/components/finance/transaction-row";
import { Icon } from "@/components/icon";
import { Page } from "@/components/page-header";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Kbd, Skeleton } from "@/components/ui/misc";
import { longDate, money, relativeDay } from "@/lib/format";
import { useHabits, useLookups, useOverview } from "@/lib/queries";
import { cn } from "@/lib/utils";

const ACCENT = { money: "bg-money-soft text-money-strong", habit: "bg-habit-soft text-habit", meds: "bg-meds-soft text-meds", health: "bg-health-soft text-health", journal: "bg-surface-2 text-text-2" } as const;

/** The cross-module home. Today it's money; habits, medicines and health slot in as cards. */
export function TodayView() {
  const t = useTranslations("today");
  const tAll = useTranslations();
  const shell = useShell();
  const { data: o, isLoading } = useOverview();
  const { category, account } = useLookups();
  const { data: habits } = useHabits();
  const [hour, setHour] = React.useState<number | null>(null);
  React.useEffect(() => setHour(new Date().getHours()), []);

  const today = todayIn(shell.me.settings.timeZone);
  const first = shell.me.name.split(" ")[0] ?? "";
  const greeting = hour === null ? "" : hour < 12 ? t("greetingMorning", { name: first }) : hour < 17 ? t("greetingAfternoon", { name: first }) : t("greetingEvening", { name: first });
  const todays = o?.recent.filter((x) => x.date === today) ?? [];
  const activity = todays.length ? todays : (o?.recent.slice(0, 5) ?? []);

  return (
    <Page>
      <p className="text-[13px] font-medium text-text-3">{longDate(today)}</p>
      <h1 className="mt-1 min-h-[34px] text-[26px] font-semibold tracking-[-0.03em]">{greeting}</h1>

      <button
        type="button"
        onClick={() => shell.openQuickAdd()}
        className="mt-6 flex h-12 w-full items-center gap-3 rounded-xl border border-border bg-surface px-4 text-left text-[14.5px] text-text-3 shadow-sm transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-md"
      >
        <span className="grid size-7 place-items-center rounded-lg bg-money text-white dark:text-[#04140d]">
          <Plus className="size-4" />
        </span>
        <span className="flex-1 truncate">{tAll("quickAdd.placeholder")}</span>
        <Kbd className="hidden sm:inline-flex">N</Kbd>
      </button>

      {isLoading || !o ? (
        <div className="mt-6 space-y-4">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="md:col-span-2">
            <CardBody className="grid gap-6 p-5 sm:grid-cols-[1fr_auto] sm:p-6">
              <SafeToSpendHero data={o} compact />
              <div className="flex gap-6 sm:flex-col sm:justify-between sm:border-l sm:border-border sm:pl-6">
                <div>
                  <p className="text-[12.5px] text-text-2">{t("spentToday")}</p>
                  <p className="num mt-1 text-[20px] font-semibold tracking-[-0.02em]">{money(o.safeToSpend.spentTodayMinor)}</p>
                </div>
                <Button asChild variant="secondary" size="sm" className="self-end sm:self-start">
                  <Link href="/finance">
                    {t("openMoney")}
                    <ArrowRight />
                  </Link>
                </Button>
              </div>
            </CardBody>
          </Card>

          {o.needsReviewCount > 0 && (
            <Link href="/finance/transactions?review=1" className="flex items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-[13.5px] text-warning md:col-span-2">
              <Tag className="size-4" />
              <span className="flex-1">{t("reviewPrompt", { count: o.needsReviewCount })}</span>
              <span className="font-medium">{t("review")} →</span>
            </Link>
          )}

          <HabitsTodayCard />

          <Card>
            <CardHeader title={t("comingUp")} />
            <CardBody>
              <UpcomingList items={o.upcoming.filter((u) => u.dueDate <= addDays(today, 10))} today={today} limit={5} emptyText={t("nothingDue")} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("activity")} />
            <CardBody className="px-3">
              {activity.length ? (
                activity.map((x) => <TransactionRow key={x.id} txn={x} category={x.categoryId ? category.get(x.categoryId) : undefined} meta={`${relativeDay(x.date, today)} · ${account.get(x.accountId)?.name ?? ""}`} onClick={() => shell.openTransaction(x)} />)
              ) : (
                <p className="py-6 text-center text-[13px] text-text-3">{t("noActivity")}</p>
              )}
            </CardBody>
          </Card>

          <section className="md:col-span-2">
            <h2 className="mb-3 mt-4 text-[13px] font-semibold text-text-2">{t("lifeAreas")}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {MODULES.map((m) => {
                const soon = m.status === "coming_soon";
                return (
                  <Link key={m.key} href={soon ? `/m/${m.key}` : (m.navigation[0]?.href ?? "/today")} className={cn("rounded-xl border border-border bg-surface p-4 shadow-sm transition-colors hover:border-border-strong", soon && "bg-transparent shadow-none")}>
                    <span className={cn("grid size-9 place-items-center rounded-lg", ACCENT[m.accent], soon && "opacity-70")}>
                      <Icon name={m.icon} className="size-[18px]" />
                    </span>
                    <p className="mt-3 text-[14px] font-medium">{tAll(m.nameKey)}</p>
                    <p className="text-[12px] text-text-3">{soon ? tAll("modules.comingSoon") : m.key === "habits" ? (habits?.summary.due ? tAll("habits.summary", habits.summary) : tAll("habits.summaryNone")) : money(o.safeToSpend.safeTodayMinor) + " safe today"}</p>
                  </Link>
                );
              })}
            </div>
          </section>

          <Link href="/assistant" className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 text-[13.5px] shadow-sm transition-colors hover:border-border-strong md:col-span-2">
            <span className="grid size-9 place-items-center rounded-lg bg-surface-2 text-money">
              <Sparkles className="size-[18px]" />
            </span>
            <span className="flex-1">
              <span className="block font-medium">{tAll("assistant.intro")}</span>
              <span className="text-text-3">{tAll("assistant.suggestions.s1")}</span>
            </span>
            <ArrowRight className="size-4 text-text-3" />
          </Link>
        </div>
      )}
    </Page>
  );
}


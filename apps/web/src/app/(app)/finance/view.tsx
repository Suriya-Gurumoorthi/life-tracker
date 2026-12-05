"use client";
import { Plus, Tag, Upload, Wallet } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Amount } from "@/components/finance/amount";
import { CategoryBreakdown, StatBlock, UpcomingList, spendDelta } from "@/components/finance/overview-parts";
import { PaceChart } from "@/components/finance/pace-chart";
import { SafeToSpendHero } from "@/components/finance/safe-to-spend";
import { SpendHeatmap } from "@/components/finance/spend-heatmap";
import { TransactionRow } from "@/components/finance/transaction-row";
import { Page, PageHeader } from "@/components/page-header";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { money, percent, relativeDay, shortDate } from "@/lib/format";
import { useLookups, useOverview } from "@/lib/queries";

export function OverviewView() {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const shell = useShell();
  const { data: o, isLoading } = useOverview();
  const { category, account } = useLookups();

  if (isLoading || !o) return <OverviewSkeleton />;

  const empty = o.recent.length === 0;
  const delta = spendDelta(o);
  const dayFraction = o.cycle.dayIndex / o.cycle.days;

  return (
    <Page wide>
      <PageHeader
        title={t("overviewTitle")}
        description={
          <>
            {t("cycleLabel", { start: shortDate(o.cycle.start), end: shortDate(o.cycle.end) })} · {t("dayOfCycle", { day: o.cycle.dayIndex, days: o.cycle.days })}
          </>
        }
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <Link href="/finance/import">
                <Upload />
                <span className="hidden sm:inline">{t("importCta")}</span>
              </Link>
            </Button>
          </>
        }
      />

      {o.needsReviewCount > 0 && (
        <Link href="/finance/transactions?review=1" className="mb-4 flex items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-[13.5px] text-warning transition-colors hover:border-warning/50">
          <Tag className="size-4 shrink-0" />
          <span className="flex-1">{t("needsReview", { count: o.needsReviewCount })}</span>
          <span className="font-medium">{t("review")} →</span>
        </Link>
      )}

      {empty ? (
        <Card>
          <EmptyState
            icon={<Wallet />}
            title={t("emptyTitle")}
            description={t("emptyBody")}
            action={
              <div className="flex gap-2">
                <Button variant="accent" onClick={() => shell.openQuickAdd()}>
                  <Plus />
                  {tc("add")}
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/finance/import">{t("importCta")}</Link>
                </Button>
              </div>
            }
          />
        </Card>
      ) : null}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardBody className="p-5 sm:p-6">
            <SafeToSpendHero data={o} />
          </CardBody>
        </Card>
        <Card className="lg:col-span-5">
          <CardBody className="grid h-full grid-cols-2 content-between gap-5 p-5 sm:p-6">
            <StatBlock
              label={t("spentCycle")}
              value={money(o.cycleSpendMinor)}
              sub={delta !== null ? <span className={delta > 0.05 ? "text-negative" : delta < -0.05 ? "text-positive" : undefined}>{t("vsLastCycle", { delta: `${delta > 0 ? "+" : "−"}${percent(Math.abs(delta))}` })}</span> : undefined}
            />
            <StatBlock label={t("incomeCycle")} value={money(o.cycleIncomeMinor)} />
            <StatBlock label={t("netWorth")} value={money(o.netWorthMinor)} tone={o.netWorthMinor < 0 ? "negative" : undefined} />
            <div className="grid gap-1 text-[12.5px]">
              <div className="flex justify-between gap-2">
                <span className="text-text-2">{t("assets")}</span>
                <span className="num">{money(o.assetsMinor, { compact: true })}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-text-2">{t("liabilities")}</span>
                <span className="num">{money(Math.abs(o.liabilitiesMinor), { compact: true })}</span>
              </div>
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader title={t("pace")} description={t("paceDesc")} />
          <CardBody>
            <PaceChart current={o.pace.current} previous={o.pace.previous} days={o.cycle.days} />
          </CardBody>
        </Card>
        <Card className="lg:col-span-4">
          <CardHeader
            title={t("upcoming")}
            action={
              <Button asChild variant="ghost" size="sm">
                <Link href="/finance/subscriptions">{tc("viewAll")}</Link>
              </Button>
            }
          />
          <CardBody>
            <UpcomingList items={o.upcoming} today={o.today} limit={6} emptyText="—" />
          </CardBody>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader
            title={t("categories")}
            description={t("categoriesDesc")}
            action={
              <Button asChild variant="ghost" size="sm">
                <Link href="/finance/budgets">{tc("viewAll")}</Link>
              </Button>
            }
          />
          <CardBody>{o.categories.length ? <CategoryBreakdown categories={o.categories} total={o.cycleSpendMinor} dayFraction={dayFraction} /> : <p className="py-6 text-center text-[13px] text-text-3">{t("noSpend")}</p>}</CardBody>
        </Card>
        <Card className="lg:col-span-5">
          <CardHeader
            title={t("recent")}
            action={
              <Button asChild variant="ghost" size="sm">
                <Link href="/finance/transactions">{tc("viewAll")}</Link>
              </Button>
            }
          />
          <CardBody className="px-3">
            {o.recent.slice(0, 8).map((x) => (
              <TransactionRow key={x.id} txn={x} category={x.categoryId ? category.get(x.categoryId) : undefined} meta={`${relativeDay(x.date, o.today)} · ${account.get(x.accountId)?.name ?? ""}`} onClick={() => shell.openTransaction(x)} />
            ))}
          </CardBody>
        </Card>

        <Card className="lg:col-span-12">
          <CardHeader
            title={t("heatmap")}
            description={t("heatmapDesc")}
            action={
              <span className="text-[12.5px] text-text-2">
                {t("spentCycle")}: <Amount minor={o.cycleSpendMinor} signed={false} colored={false} className="font-medium text-text" />
              </span>
            }
          />
          <CardBody>
            <SpendHeatmap days={o.heatmap} />
          </CardBody>
        </Card>
      </div>
    </Page>
  );
}

function OverviewSkeleton() {
  return (
    <Page wide>
      <Skeleton className="h-7 w-40" />
      <Skeleton className="mt-2 h-4 w-64" />
      <div className="mt-8 grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-48 rounded-xl lg:col-span-7" />
        <Skeleton className="h-48 rounded-xl lg:col-span-5" />
        <Skeleton className="h-72 rounded-xl lg:col-span-8" />
        <Skeleton className="h-72 rounded-xl lg:col-span-4" />
      </div>
    </Page>
  );
}

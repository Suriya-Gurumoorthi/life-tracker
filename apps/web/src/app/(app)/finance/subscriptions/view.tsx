"use client";
import { todayIn } from "@life/core";
import type { RecurringDTO } from "@life/core/finance";
import { Check, Ellipsis, Repeat, TrendingDown, TrendingUp, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CategoryIcon } from "@/components/icon";
import { Page, PageHeader } from "@/components/page-header";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { Badge, EmptyState, Skeleton } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { money, relativeDay } from "@/lib/format";
import { useLookups, useRecurring, useSetRecurringStatus } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function SubscriptionsView() {
  const t = useTranslations("subs");
  const { data, isLoading } = useRecurring();
  const setStatus = useSetRecurringStatus();
  const { category } = useLookups();
  const { me } = useShell();
  const today = todayIn(me.settings.timeZone);

  const active = (data ?? []).filter((r) => r.status === "active").sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const suggested = (data ?? []).filter((r) => r.status === "suggested");
  const outflows = active.filter((r) => r.amountMinor < 0);
  const monthly = outflows.reduce((s, r) => s + Math.abs(r.monthlyMinor), 0);

  const act = (r: RecurringDTO, status: "active" | "ignored" | "cancelled") =>
    setStatus.mutate({ id: r.id, status }, { onError: (e) => toast.error(errorMessage(e)), onSuccess: () => status !== "active" && toast(r.merchant, { description: status === "cancelled" ? t("cancelled") : t("ignore") }) });

  const row = (r: RecurringDTO, mode: "active" | "suggested") => {
    const c = r.categoryId ? category.get(r.categoryId) : undefined;
    return (
      <div key={r.id} className="flex items-center gap-3 px-5 py-3">
        <CategoryIcon icon={c?.icon ?? "repeat"} group={c?.group} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-[14px] font-medium">
            {r.merchant}
            {r.priceChangeMinor ? (
              <Badge tone={r.priceChangeMinor < 0 ? "negative" : "money"}>
                {r.priceChangeMinor < 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                {r.priceChangeMinor < 0 ? t("priceUp", { amount: money(Math.abs(r.priceChangeMinor)) }) : t("priceDown", { amount: money(r.priceChangeMinor) })}
              </Badge>
            ) : null}
          </p>
          <p className="text-[12.5px] text-text-3">
            {t(`every.${r.cadence}`)}
            {r.variable && ` · ${t("variable")}`} · {t("next", { date: relativeDay(r.nextDue, today) })}
          </p>
        </div>
        <span className={cn("num text-[14px] font-medium", r.amountMinor > 0 && "text-positive")}>
          {r.amountMinor > 0 ? "+" : ""}
          {money(Math.abs(r.amountMinor))}
        </span>
        {mode === "suggested" ? (
          <div className="flex gap-1">
            <Button variant="ghost" size="icon-sm" aria-label={t("ignore")} onClick={() => act(r, "ignored")}>
              <X />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => act(r, "active")}>
              <Check />
              {t("confirm")}
            </Button>
          </div>
        ) : (
          <Menu>
            <MenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More">
                <Ellipsis />
              </Button>
            </MenuTrigger>
            <MenuContent>
              <MenuItem onSelect={() => act(r, "cancelled")}>{t("cancelled")}</MenuItem>
              <MenuItem onSelect={() => act(r, "ignored")}>{t("ignore")}</MenuItem>
            </MenuContent>
          </Menu>
        )}
      </div>
    );
  };

  return (
    <Page>
      <PageHeader title={t("title")} description={t("desc")} />
      {isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : !data?.length ? (
        <Card>
          <EmptyState icon={<Repeat />} title={t("title")} description={t("empty")} />
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Card className="p-5">
              <p className="text-[12.5px] text-text-2">{t("monthlyTotal")}</p>
              <p className="num mt-1 text-[24px] font-semibold tracking-[-0.03em]">{money(monthly)}</p>
            </Card>
            <Card className="p-5">
              <p className="text-[12.5px] text-text-2">{t("yearlyTotal")}</p>
              <p className="num mt-1 text-[24px] font-semibold tracking-[-0.03em]">{money(monthly * 12)}</p>
            </Card>
          </div>
          {suggested.length > 0 && (
            <Card className="border-money/30">
              <CardHeader title={t("suggested")} description={t("suggestedDesc")} />
              <CardBody className="divide-y divide-border px-0 pb-1 pt-2">{suggested.map((r) => row(r, "suggested"))}</CardBody>
            </Card>
          )}
          {active.length > 0 && (
            <Card>
              <CardHeader title={t("active")} />
              <CardBody className="divide-y divide-border px-0 pb-1 pt-2">{active.map((r) => row(r, "active"))}</CardBody>
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}

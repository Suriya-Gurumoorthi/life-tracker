"use client";
import type { BudgetLineDTO } from "@life/core/finance";
import { Gauge, Plus, Sparkles, Trash } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { CategoryPicker } from "@/components/finance/category-picker";
import { CategoryIcon } from "@/components/icon";
import { Page, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, MoneyInput } from "@/components/ui/input";
import { Badge, EmptyState, Meter, Skeleton } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { money, parseRupees, rupeesInput, shortDate } from "@/lib/format";
import { useBudgets, useDeleteBudget, useLookups, useUpsertBudget } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function BudgetsView() {
  const t = useTranslations("budgets");
  const { data, isLoading } = useBudgets();
  const { category } = useLookups();
  const upsert = useUpsertBudget();
  const [dialog, setDialog] = React.useState<{ open: boolean; line: BudgetLineDTO | null; overall?: boolean }>({ open: false, line: null });

  if (isLoading || !data) {
    return (
      <Page>
        <Skeleton className="h-7 w-40" />
        <Skeleton className="mt-8 h-40 rounded-xl" />
      </Page>
    );
  }

  const overall = data.lines.find((l) => l.categoryId === null);
  const lines = data.lines.filter((l) => l.categoryId !== null);
  const dayFraction = data.cycle.dayIndex / data.cycle.days;
  const budgeted = new Set(lines.map((l) => l.categoryId));
  const suggestions = data.suggestions.filter((s) => !budgeted.has(s.categoryId)).slice(0, 6);

  return (
    <Page>
      <PageHeader
        title={t("title")}
        description={t("desc", { start: shortDate(data.cycle.start), end: shortDate(data.cycle.end) })}
        actions={
          <Button variant="primary" size="sm" onClick={() => setDialog({ open: true, line: null })}>
            <Plus />
            {t("add")}
          </Button>
        }
      />

      <Card className="mb-4">
        <CardBody className="p-5 sm:p-6">
          {overall ? (
            <BudgetLine line={overall} dayFraction={dayFraction} big onEdit={() => setDialog({ open: true, line: overall, overall: true })} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold">{t("overall")}</p>
                <p className="text-[13px] text-text-2">{t("overallOption")}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setDialog({ open: true, line: null, overall: true })}>
                <Plus />
                {t("add")}
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {lines.length ? (
        <Card className="divide-y divide-border">
          {lines.map((l) => (
            <div key={l.id} className="px-5 py-4">
              <BudgetLine line={l} dayFraction={dayFraction} group={l.categoryId ? category.get(l.categoryId)?.group : undefined} onEdit={() => setDialog({ open: true, line: l })} />
            </div>
          ))}
        </Card>
      ) : (
        <Card>
          <EmptyState icon={<Gauge />} title={t("add")} description={t("empty")} />
        </Card>
      )}

      <p className="mt-3 flex items-center gap-2 px-1 text-[12px] text-text-3">
        <span className="h-3 w-0.5 rounded-full bg-text/60" />
        {t("todayMarker")}
      </p>

      {suggestions.length > 0 && (
        <Card className="mt-6">
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <Sparkles className="size-4 text-money" />
                {t("suggestions")}
              </span>
            }
            description={t("suggestionHint")}
          />
          <CardBody className="divide-y divide-border px-0 pb-1">
            {suggestions.map((s) => {
              const c = category.get(s.categoryId);
              const rounded = Math.ceil(s.averageMinor / 50000) * 50000;
              return (
                <div key={s.categoryId} className="flex items-center gap-3 px-5 py-3">
                  <CategoryIcon icon={c?.icon} group={c?.group} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{s.name}</p>
                    <p className="num text-[12.5px] text-text-3">~{money(s.averageMinor)}</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={upsert.isPending && upsert.variables?.categoryId === s.categoryId}
                    onClick={() => upsert.mutate({ categoryId: s.categoryId, amountMinor: rounded }, { onError: (e) => toast.error(errorMessage(e)) })}
                  >
                    {t("use", { amount: money(rounded) })}
                  </Button>
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}

      <BudgetDialog state={dialog} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} />
    </Page>
  );
}

function BudgetLine({ line, dayFraction, big, group, onEdit }: { line: BudgetLineDTO; dayFraction: number; big?: boolean; group?: string; onEdit: () => void }) {
  const t = useTranslations("budgets");
  const left = line.amountMinor - line.spentMinor;
  const over = left < 0;
  const ahead = !over && line.spentMinor > line.expectedToDateMinor * 1.1;
  return (
    <button type="button" onClick={onEdit} className="block w-full text-left">
      <div className="flex items-center gap-3">
        {!big && <CategoryIcon icon={line.icon} group={group} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className={cn("truncate font-medium", big ? "text-[15px]" : "text-[14px]")}>{big ? t("overall") : line.name}</span>
            <span className="num shrink-0 text-[13px] text-text-2">
              <span className={cn("font-semibold text-text", big && "text-[18px]")}>{money(line.spentMinor)}</span> / {money(line.amountMinor)}
            </span>
          </div>
          <Meter value={line.spentMinor} max={line.amountMinor} marker={line.amountMinor * dayFraction} tone={over ? "negative" : ahead ? "warning" : "money"} className={cn("mt-2.5", big && "h-2")} />
          <div className="mt-2 flex items-center justify-between text-[12.5px]">
            <span className={over ? "font-medium text-negative" : "text-text-2"}>{over ? t("over", { amount: money(-left) }) : t("left", { amount: money(left) })}</span>
            {!over && <Badge tone={ahead ? "warning" : "money"}>{ahead ? t("aheadOfPace") : t("onPace")}</Badge>}
          </div>
        </div>
      </div>
    </button>
  );
}

function BudgetDialog({ state, onOpenChange }: { state: { open: boolean; line: BudgetLineDTO | null; overall?: boolean }; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("budgets");
  const tc = useTranslations("common");
  const upsert = useUpsertBudget();
  const remove = useDeleteBudget();
  const [categoryId, setCategoryId] = React.useState<string | null>(null);
  const [amount, setAmount] = React.useState("");

  React.useEffect(() => {
    if (state.open) {
      setCategoryId(state.line?.categoryId ?? null);
      setAmount(state.line ? rupeesInput(state.line.amountMinor) : "");
    }
  }, [state.open, state.line]);

  const overall = state.overall || (state.line && state.line.categoryId === null);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    const minor = parseRupees(amount);
    if (!minor || (!overall && !categoryId)) return;
    try {
      await upsert.mutateAsync({ categoryId: overall ? null : categoryId, amountMinor: minor });
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Dialog open={state.open} onOpenChange={onOpenChange}>
      <DialogContent
        title={state.line ? t("edit") : t("add")}
        footer={
          <>
            {state.line && (
              <Button variant="ghost" className="mr-auto text-negative hover:bg-negative-soft hover:text-negative" loading={remove.isPending} onClick={() => remove.mutate(state.line!.id, { onSuccess: () => onOpenChange(false) })}>
                <Trash />
                {tc("delete")}
              </Button>
            )}
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button variant="primary" type="submit" form="budget-form" loading={upsert.isPending}>
              {tc("save")}
            </Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={onSave} className="space-y-4">
          {!overall && (
            <Field label={t("category")}>
              <CategoryPicker value={categoryId} onChange={setCategoryId} kind="expense" />
            </Field>
          )}
          <Field label={t("amount")} htmlFor="b-amount">
            <MoneyInput id="b-amount" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

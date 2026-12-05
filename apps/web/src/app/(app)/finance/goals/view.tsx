"use client";
import { todayIn } from "@life/core";
import type { GoalDTO } from "@life/core/finance";
import { Ellipsis, Plus, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Page, PageHeader } from "@/components/page-header";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, MoneyInput, NativeSelect } from "@/components/ui/input";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { Badge, EmptyState, Skeleton } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { money, parseRupees, rupeesInput } from "@/lib/format";
import { useContribute, useDeleteGoal, useGoals, useSaveGoal } from "@/lib/queries";

const monthYear = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" });
const fmtMonth = (d: string) => monthYear.format(new Date(`${d}T12:00:00`));
const GOAL_ICONS = ["target", "shield", "plane", "home", "car", "laptop", "smartphone", "graduation-cap", "gift", "heart-pulse"];

export function GoalsView() {
  const t = useTranslations("goals");
  const { data: goals, isLoading } = useGoals();
  const [edit, setEdit] = React.useState<{ open: boolean; goal: GoalDTO | null }>({ open: false, goal: null });
  const [contrib, setContrib] = React.useState<GoalDTO | null>(null);
  const remove = useDeleteGoal();

  return (
    <Page>
      <PageHeader
        title={t("title")}
        description={goals?.length ? `${money(goals.reduce((s, g) => s + g.savedMinor, 0))} saved across ${goals.length}` : " "}
        actions={
          <Button variant="primary" size="sm" onClick={() => setEdit({ open: true, goal: null })}>
            <Plus />
            {t("add")}
          </Button>
        }
      />
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      ) : !goals?.length ? (
        <Card>
          <EmptyState icon={<Target />} title={t("add")} description={t("empty")} action={<Button variant="accent" onClick={() => setEdit({ open: true, goal: null })}>{t("add")}</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map((g) => {
            const pct = Math.min(1, g.savedMinor / g.targetMinor);
            const done = pct >= 1;
            return (
              <Card key={g.id} className="flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-money-soft text-money-strong">
                    <Icon name={g.icon} className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{g.name}</p>
                    <p className="text-[12.5px] text-text-3">{g.targetDate ? `By ${fmtMonth(g.targetDate)}` : `${money(g.monthlyContributionMinor)}/month`}</p>
                  </div>
                  <Menu>
                    <MenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="More">
                        <Ellipsis />
                      </Button>
                    </MenuTrigger>
                    <MenuContent>
                      <MenuItem onSelect={() => setEdit({ open: true, goal: g })}>{t("edit")}</MenuItem>
                      <MenuItem destructive onSelect={() => remove.mutate(g.id, { onError: (e) => toast.error(errorMessage(e)) })}>
                        Delete
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                </div>

                <div className="mt-6 flex items-end justify-between gap-3">
                  <p className="num text-[24px] font-semibold leading-none tracking-[-0.03em]">{money(g.savedMinor)}</p>
                  <p className="num text-[13px] text-text-3">{Math.round(pct * 100)}%</p>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-money transition-[width] duration-700" style={{ width: `${Math.max(1.5, pct * 100)}%` }} />
                </div>
                <p className="mt-2 text-[12.5px] text-text-2">{t("saved", { saved: money(g.savedMinor, { compact: true }), target: money(g.targetMinor, { compact: true }) })}</p>

                <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                  <p className="text-[12.5px] text-text-3">
                    {done ? (
                      <Badge tone="money">{t("complete")}</Badge>
                    ) : g.requiredMonthlyMinor && g.targetDate ? (
                      t("required", { amount: money(g.requiredMonthlyMinor), date: fmtMonth(g.targetDate) })
                    ) : g.projectedDate ? (
                      t("projected", { date: fmtMonth(g.projectedDate) })
                    ) : (
                      t("noPace")
                    )}
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => setContrib(g)}>
                    <Plus />
                    {t("contribute")}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <GoalDialog open={edit.open} goal={edit.goal} onOpenChange={(open) => setEdit((s) => ({ ...s, open }))} />
      <ContributionDialog goal={contrib} onClose={() => setContrib(null)} />
    </Page>
  );
}

function GoalDialog({ open, goal, onOpenChange }: { open: boolean; goal: GoalDTO | null; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("goals");
  const tc = useTranslations("common");
  const save = useSaveGoal();
  const [icon, setIcon] = React.useState("target");
  React.useEffect(() => {
    if (open) setIcon(goal?.icon ?? "target");
  }, [open, goal]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      await save.mutateAsync({
        ...(goal ? { id: goal.id } : {}),
        name: String(f.get("name")).trim(),
        icon,
        targetMinor: parseRupees(String(f.get("target"))) ?? 0,
        targetDate: String(f.get("date") || "") || null,
        monthlyContributionMinor: parseRupees(String(f.get("monthly") || "0")) ?? 0,
      });
      toast.success(tc("saved"));
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={goal ? t("edit") : t("add")}
        footer={
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button variant="primary" type="submit" form="goal-form" loading={save.isPending}>
              {tc("save")}
            </Button>
          </>
        }
      >
        <form id="goal-form" key={goal?.id ?? "new"} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <Field label={t("name")} htmlFor="g-name" className="sm:col-span-2">
            <Input id="g-name" name="name" defaultValue={goal?.name} placeholder="Emergency fund" required />
          </Field>
          <div className="flex flex-wrap gap-1.5 sm:col-span-2" role="radiogroup" aria-label="Icon">
            {GOAL_ICONS.map((i) => (
              <button key={i} type="button" role="radio" aria-checked={icon === i} onClick={() => setIcon(i)} className={`grid size-9 place-items-center rounded-lg border transition-colors ${icon === i ? "border-money bg-money-soft text-money-strong" : "border-border text-text-2 hover:bg-surface-2"}`}>
                <Icon name={i} />
              </button>
            ))}
          </div>
          <Field label={t("target")} htmlFor="g-target">
            <MoneyInput id="g-target" name="target" defaultValue={goal ? rupeesInput(goal.targetMinor) : ""} required />
          </Field>
          <Field label={t("targetDate")} htmlFor="g-date" hint="Optional">
            <Input id="g-date" name="date" type="date" defaultValue={goal?.targetDate ?? ""} />
          </Field>
          <Field label={t("monthly")} htmlFor="g-monthly" className="sm:col-span-2">
            <MoneyInput id="g-monthly" name="monthly" defaultValue={goal ? rupeesInput(goal.monthlyContributionMinor) : ""} />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ContributionDialog({ goal, onClose }: { goal: GoalDTO | null; onClose: () => void }) {
  const t = useTranslations("goals");
  const tc = useTranslations("common");
  const { me } = useShell();
  const contribute = useContribute();
  const [amount, setAmount] = React.useState("");
  const [direction, setDirection] = React.useState<"in" | "out">("in");
  React.useEffect(() => {
    if (goal) {
      setAmount(goal.monthlyContributionMinor ? rupeesInput(goal.monthlyContributionMinor) : "");
      setDirection("in");
    }
  }, [goal]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const minor = parseRupees(amount);
    if (!goal || !minor) return;
    try {
      await contribute.mutateAsync({ id: goal.id, amountMinor: direction === "in" ? minor : -minor, date: todayIn(me.settings.timeZone) });
      toast.success(t("contributed", { amount: money(minor), goal: goal.name }));
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Dialog open={Boolean(goal)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title={goal?.name ?? ""}
        description={goal ? t("saved", { saved: money(goal.savedMinor), target: money(goal.targetMinor) }) : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              {tc("cancel")}
            </Button>
            <Button variant="accent" type="submit" form="contrib-form" loading={contribute.isPending}>
              {direction === "in" ? t("contribute") : t("withdraw")}
            </Button>
          </>
        }
      >
        <form id="contrib-form" onSubmit={onSubmit} className="grid grid-cols-[auto_1fr] items-end gap-3">
          <Field label=" ">
            <NativeSelect value={direction} onChange={(e) => setDirection(e.target.value as "in" | "out")} aria-label="Direction">
              <option value="in">{t("contribute")}</option>
              <option value="out">{t("withdraw")}</option>
            </NativeSelect>
          </Field>
          <Field label={t("contributionAmount")} htmlFor="c-amount">
            <MoneyInput id="c-amount" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus required />
          </Field>
        </form>
      </DialogContent>
    </Dialog>
  );
}

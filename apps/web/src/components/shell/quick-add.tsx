"use client";
import { todayIn } from "@life/core";
import * as D from "@radix-ui/react-dialog";
import { parseHabitQuickAdd } from "@life/core/habits";
import { CalendarDays, CornerDownLeft, Landmark, LoaderCircle, SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { useHabitCheckin } from "@/components/habits/use-checkin";
import { HABIT_COLORS } from "@/components/habits/style";
import { CategoryIcon, Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { money, relativeDay } from "@/lib/format";
import { previewQuickAdd, useCategories, useDeleteTransaction, useHabits, useQuickAdd, type QuickAddResponse } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useShell } from "./shell-context";

const EXAMPLES = ["450 swiggy dinner", "1.2k petrol yesterday", "salary 85000", "ola 320 card"];

/**
 * The fastest way in: type a sentence, see it understood live, press Enter.
 * The preview uses the instant rules parser; saving lets the AI refine it.
 */
export function QuickAddDialog({ open, initialText, onOpenChange, onDetailed }: { open: boolean; initialText: string; onOpenChange: (o: boolean) => void; onDetailed: () => void }) {
  const t = useTranslations("quickAdd");
  const { me } = useShell();
  const [text, setText] = React.useState("");
  const [preview, setPreview] = React.useState<QuickAddResponse["parse"] | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  const save = useQuickAdd();
  const remove = useDeleteTransaction();
  const { data: categories = [] } = useCategories();
  const today = todayIn(me.settings.timeZone);
  const th = useTranslations("habits");
  const { data: habitData } = useHabits();
  const { apply: checkIn, pending: checkingIn } = useHabitCheckin();

  // "water 2" or "meditated" checks in a habit instead of logging money. Money wins when the
  // number is clearly an amount (e.g. "water bill 450") or when the text names no habit.
  const habitMatch = React.useMemo(() => {
    const habits = habitData?.habits.filter((h) => !h.archived && !h.paused && !h.autoSource) ?? [];
    const m = parseHabitQuickAdd(text, habits, today);
    if (!m) return null;
    const habit = habits.find((h) => h.id === m.habitId)!;
    const rupees = preview?.amountMinor ? preview.amountMinor / 100 : 0;
    const looksLikeMoney = rupees > 0 && (habit.kind === "check" || rupees > Math.max(habit.target * 2, 20));
    return looksLikeMoney ? null : { ...m, habit };
  }, [text, habitData, today, preview]);

  React.useEffect(() => {
    if (open) {
      setText(initialText);
      setPreview(null);
    }
  }, [open, initialText]);

  React.useEffect(() => {
    const q = text.trim();
    if (!q) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreviewing(true);
    const id = setTimeout(async () => {
      try {
        const r = await previewQuickAdd(q);
        if (!cancelled) setPreview(r.parse);
      } catch {
        /* keep the last preview */
      } finally {
        if (!cancelled) setPreviewing(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [text]);

  async function submit() {
    const q = text.trim();
    if (!q || save.isPending || checkingIn) return;
    if (habitMatch) {
      const { habit, skip, amount, date } = habitMatch;
      const current = date === today ? habit.today.value : 0;
      const value = habit.kind === "count" ? current + amount : 1;
      const res = await checkIn(habit, { date, ...(skip ? { skip: true } : { value }) }, { toast: true });
      if (res) onOpenChange(false);
      return;
    }
    try {
      const r = await save.mutateAsync(q);
      onOpenChange(false);
      const txn = r.transaction;
      if (!txn) return;
      toast.success(t("saved", { amount: money(Math.abs(txn.amountMinor)), category: r.parse.categoryName ?? "—" }), {
        description: txn.description,
        action: {
          label: t("undo"),
          onClick: () => remove.mutate(txn.id, { onSuccess: () => toast(t("removed")) }),
        },
      });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const cat = preview?.categoryId ? categories.find((c) => c.id === preview.categoryId) : undefined;
  const hasAmount = Boolean(preview?.amountMinor);

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-in" />
        <D.Content
          className="fixed inset-x-0 bottom-0 z-50 overflow-hidden rounded-t-2xl border-t border-border bg-surface shadow-lg outline-none data-[state=open]:animate-pop sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-[14vh] sm:w-[calc(100vw-24px)] sm:max-w-[560px] sm:-translate-x-1/2 sm:rounded-xl sm:border"
          aria-describedby={undefined}
        >
          <D.Title className="sr-only">{t("title")}</D.Title>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <div className="flex items-center gap-3 px-5 pt-5">
              <span className="text-[22px] font-medium text-text-3">₹</span>
              <input
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("placeholder")}
                aria-label={t("title")}
                className="h-11 min-w-0 flex-1 bg-transparent text-[20px] tracking-[-0.01em] outline-none placeholder:text-text-3"
                autoComplete="off"
                enterKeyHint="done"
              />
              {previewing && <LoaderCircle className="size-4 animate-spin text-text-3" />}
            </div>

            <div className="min-h-[92px] px-5 pb-4 pt-3">
              {!text.trim() ? (
                <div>
                  <p className="text-[13px] text-text-2">{t("hint")}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {EXAMPLES.map((ex) => (
                      <button key={ex} type="button" onClick={() => setText(ex)} className="rounded-full border border-border px-2.5 py-1 text-[12.5px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text">
                        {ex}
                      </button>
                    ))}
                  </div>
                </div>
              ) : habitMatch ? (
                <div className="animate-in">
                  <div className="flex items-center gap-3">
                    <span className={cn("grid size-9 place-items-center rounded-lg", HABIT_COLORS[habitMatch.habit.color].tile)}>
                      <Icon name={habitMatch.habit.icon} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium">{habitMatch.habit.name}</p>
                      <p className="text-[12.5px] text-text-3">
                        {habitMatch.skip ? th("skip") : habitMatch.habit.kind === "count" ? `+${habitMatch.amount}${habitMatch.habit.unit ? ` ${habitMatch.habit.unit}` : ""}` : th("day.done")} · {relativeDay(habitMatch.date, today)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[12.5px] text-text-3">{th("quick.hint")}</p>
                </div>
              ) : preview ? (
                <div className="animate-in">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-[15px] font-medium">{preview.description || preview.merchant}</p>
                    <p className={cn("num text-[20px] font-semibold tracking-[-0.02em]", preview.direction === "income" && "text-positive", !hasAmount && "text-text-3")}>
                      {hasAmount ? `${preview.direction === "income" ? "+" : "−"}${money(preview.amountMinor!)}` : "₹—"}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Chip icon={cat ? <CategoryIcon icon={cat.icon} group={cat.group} size="sm" className="-ml-1 size-5" /> : null} label={t("previewCategory")} value={preview.categoryName ?? "—"} warn={!preview.categoryName} />
                    <Chip icon={<CalendarDays className="size-3.5" />} label={t("previewDate")} value={relativeDay(preview.date, today)} />
                    <Chip icon={<Landmark className="size-3.5" />} label={t("previewAccount")} value={preview.accountName ?? "—"} />
                  </div>
                  {!hasAmount && <p className="mt-2.5 text-[12.5px] text-warning">{t("previewNoAmount")}</p>}
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border bg-canvas/60 px-3 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
              <Button type="button" variant="ghost" size="sm" onClick={onDetailed}>
                <SlidersHorizontal />
                {t("detailed")}
              </Button>
              <Button type="submit" variant="accent" size="sm" disabled={!hasAmount && !habitMatch} loading={save.isPending || checkingIn}>
                {habitMatch ? th("quick.cta") : t("save")}
                <Kbd className="border-white/25 bg-white/15 text-white/85 dark:border-black/20 dark:bg-black/10 dark:text-black/70">
                  <CornerDownLeft className="size-3" />
                </Kbd>
              </Button>
            </div>
          </form>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function Chip({ icon, label, value, warn }: { icon: React.ReactNode; label: string; value: string; warn?: boolean }) {
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-surface-2/60 px-2 text-[12.5px]", warn && "border-warning/40 bg-warning-soft")}>
      {icon && <span className="text-text-3">{icon}</span>}
      <span className="sr-only">{label}:</span>
      <span className={warn ? "text-warning" : "text-text"}>{value}</span>
    </span>
  );
}

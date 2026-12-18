"use client";
import type { HabitDTO } from "@life/core/habits";
import { ArrowDown, ArrowUp, Check, Ellipsis, Flame, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Badge } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { useHabitAction, useSaveHabit } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { HABIT_COLORS } from "./style";
import { useHabitCheckin } from "./use-checkin";
import { WeekDots } from "./week-dots";

export function useStreakText() {
  const t = useTranslations("habits");
  return (h: Pick<HabitDTO, "streak">) => (h.streak.unit === "week" ? t("streakWeek", { n: h.streak.current }) : t("streakDay", { n: h.streak.current }));
}

export function scheduleText(h: HabitDTO, t: ReturnType<typeof useTranslations>): string {
  if (h.autoSource) return t("autoNote").split(":")[0]!;
  if (h.scheduleType === "weekly") return t("perWeek", { n: h.timesPerWeek });
  if (h.scheduleType === "days") return h.days.length === 5 && h.days.every((d) => d <= 5) ? t("weekdays") : h.days.map((d) => t(`dayLong.${d}`).slice(0, 3)).join(", ");
  return t("every");
}

/**
 * One habit on the checklist: a big tick (or +/− stepper for counters), the
 * name, its week at a glance and its streak.
 */
export function HabitRow({ habit: h, compact = false, onEdit, onMove }: { habit: HabitDTO; compact?: boolean; onEdit?: (h: HabitDTO) => void; onMove?: (dir: -1 | 1) => void }) {
  const t = useTranslations("habits");
  const streakText = useStreakText();
  const { apply, pending } = useHabitCheckin();
  const color = HABIT_COLORS[h.color];
  const done = h.today.state === "done";
  const skipped = h.today.state === "skipped";
  const isCount = h.kind === "count";
  const locked = Boolean(h.autoSource) || h.paused;

  const toggle = () => apply(h, done ? { value: 0 } : { value: isCount ? h.target : 1 }, { toast: true });
  const step = (delta: 1 | -1) => {
    const next = Math.max(0, h.today.value + delta);
    return apply(h, { value: next }, { toast: delta === 1 && next >= h.target });
  };

  return (
    <div className={cn("flex items-center gap-3", compact ? "py-2" : "px-4 py-3.5 sm:px-5")}>
      <button
        type="button"
        onClick={toggle}
        disabled={locked || pending}
        aria-pressed={done}
        aria-label={done ? t("markUndone", { name: h.name }) : t("markDone", { name: h.name })}
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-xl transition-all duration-200 active:scale-95 disabled:cursor-default",
          done ? `${color.solid} text-white dark:text-[#10100f]` : skipped ? "border border-dashed border-text-3 text-text-3" : `${color.tile} enabled:hover:brightness-95`,
        )}
      >
        {done ? <Check className="size-5" strokeWidth={3} /> : <Icon name={h.icon} className="size-5" />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link href={`/habits/${h.id}`} className={cn("truncate text-[14.5px] font-medium hover:underline", done && "text-text-2")}>
            {h.name}
          </Link>
          {h.paused && <Badge>{t("paused")}</Badge>}
          {skipped && <Badge tone="outline">{t("skip")}</Badge>}
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-text-3">
          {isCount && !skipped && (
            <span className="num text-text-2">
              {t("progress", { value: h.today.value, target: h.target, unit: h.unit ? ` ${h.unit}` : "" })}
            </span>
          )}
          {h.weekProgress && <span className="num">{t("weekProgress", h.weekProgress)}</span>}
          {h.streak.current > 0 && (
            <span className={cn("inline-flex items-center gap-1 font-medium", color.text)}>
              <Flame className="size-3.5" aria-hidden />
              {streakText(h)}
            </span>
          )}
          {!isCount && !h.weekProgress && h.streak.current === 0 && <span>{scheduleText(h, t)}</span>}
        </p>
      </div>

      {!compact && <WeekDots habit={h} className="hidden sm:flex" />}

      {isCount && !locked && !skipped && (
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="icon-sm" aria-label={t("decrease")} disabled={pending || h.today.value <= 0} onClick={() => step(-1)}>
            <Minus />
          </Button>
          <Button variant="secondary" size="icon-sm" aria-label={t("increase")} disabled={pending} onClick={() => step(1)}>
            <Plus />
          </Button>
        </div>
      )}

      {!compact && <RowMenu habit={h} onEdit={onEdit} onMove={onMove} />}
    </div>
  );
}

function RowMenu({ habit: h, onEdit, onMove }: { habit: HabitDTO; onEdit?: (h: HabitDTO) => void; onMove?: (dir: -1 | 1) => void }) {
  const t = useTranslations("habits");
  const { apply } = useHabitCheckin();
  const act = useHabitAction();
  const save = useSaveHabit();
  const skipped = h.today.state === "skipped";
  const fail = (e: unknown) => toast.error(errorMessage(e));
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`${h.name}: more`}>
          <Ellipsis />
        </Button>
      </MenuTrigger>
      <MenuContent>
        <MenuItem onSelect={() => onEdit?.(h)}>{t("edit")}</MenuItem>
        {!h.autoSource && !h.paused && (
          <MenuItem onSelect={() => apply(h, skipped ? { value: 0 } : { skip: true }, { toast: true })}>{skipped ? t("unskip") : t("skip")}</MenuItem>
        )}
        <MenuItem onSelect={() => act.mutate({ id: h.id, action: h.paused ? "resume" : "pause" }, { onError: fail })}>{h.paused ? t("resume") : t("pause")}</MenuItem>
        {onMove && (
          <>
            <MenuItem onSelect={() => onMove(-1)}>
              <ArrowUp className="size-4" /> {t("moveUp")}
            </MenuItem>
            <MenuItem onSelect={() => onMove(1)}>
              <ArrowDown className="size-4" /> {t("moveDown")}
            </MenuItem>
          </>
        )}
        <MenuSeparator />
        <MenuItem onSelect={() => save.mutate({ id: h.id, archived: !h.archived }, { onError: fail })}>{h.archived ? t("unarchive") : t("archive")}</MenuItem>
        <MenuItem
          destructive
          onSelect={() => {
            if (window.confirm(t("deleteConfirm", { name: h.name }))) act.mutate({ id: h.id, action: "delete" }, { onError: fail });
          }}
        >
          {t("delete")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

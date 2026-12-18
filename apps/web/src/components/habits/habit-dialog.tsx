"use client";
import { HABIT_TEMPLATES, type HabitColor, type HabitDTO, type HabitKind, type HabitScheduleType, type HabitTemplate } from "@life/core/habits";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/api";
import { useSaveHabit } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { HABIT_COLORS, HABIT_COLOR_KEYS, HABIT_ICONS } from "./style";

interface Draft {
  name: string;
  icon: string;
  color: HabitColor;
  kind: HabitKind;
  target: number;
  unit: string;
  scheduleType: HabitScheduleType;
  days: number[];
  timesPerWeek: number;
  reminderTime: string;
  autoSource: "no_spend" | null;
}

const BLANK: Draft = { name: "", icon: "flame", color: "orange", kind: "check", target: 1, unit: "", scheduleType: "daily", days: [], timesPerWeek: 3, reminderTime: "", autoSource: null };

const fromHabit = (h: HabitDTO): Draft => ({ name: h.name, icon: h.icon, color: h.color, kind: h.kind, target: h.target, unit: h.unit ?? "", scheduleType: h.scheduleType, days: h.days, timesPerWeek: h.scheduleType === "weekly" ? h.timesPerWeek : 3, reminderTime: h.reminderTime ?? "", autoSource: h.autoSource });
const fromTemplate = (tpl: HabitTemplate): Draft => ({ name: tpl.name, icon: tpl.icon, color: tpl.color, kind: tpl.kind, target: tpl.target, unit: tpl.unit ?? "", scheduleType: tpl.scheduleType, days: tpl.days, timesPerWeek: tpl.scheduleType === "weekly" ? tpl.timesPerWeek : 3, reminderTime: "", autoSource: tpl.autoSource });

function Segmented<T extends string>({ value, onChange, options, label, disabled }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string }>; label: string; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn("h-8 rounded-md px-2 text-[13px] font-medium transition-colors disabled:opacity-60", value === o.value ? "bg-surface text-text shadow-sm" : "text-text-2 hover:text-text")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function HabitDialog({ open, habit, onOpenChange, existingNames = [] }: { open: boolean; habit: HabitDTO | null; onOpenChange: (o: boolean) => void; existingNames?: string[] }) {
  const t = useTranslations("habits");
  const tc = useTranslations("common");
  const save = useSaveHabit();
  const [d, setD] = React.useState<Draft>(BLANK);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (open) {
      setD(habit ? fromHabit(habit) : BLANK);
      setError(null);
    }
  }, [open, habit]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((s) => ({ ...s, [k]: v }));
  const auto = Boolean(d.autoSource);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!d.name.trim()) return setError("Give it a name");
    if (d.scheduleType === "days" && d.days.length === 0) return setError(t("schedule") + ": pick at least one day");
    try {
      await save.mutateAsync({
        ...(habit ? { id: habit.id } : {}),
        name: d.name.trim(),
        icon: d.icon,
        color: d.color,
        kind: d.kind,
        target: d.kind === "count" ? Math.max(1, d.target) : 1,
        unit: d.kind === "count" && d.unit.trim() ? d.unit.trim() : null,
        scheduleType: d.scheduleType,
        days: d.scheduleType === "days" ? d.days : [],
        timesPerWeek: d.scheduleType === "weekly" ? d.timesPerWeek : 7,
        reminderTime: d.reminderTime || null,
        ...(habit ? {} : { autoSource: d.autoSource }),
      });
      toast.success(t("saved"));
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const templates = HABIT_TEMPLATES.filter((tpl) => !existingNames.some((n) => n.toLowerCase() === tpl.name.toLowerCase()));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={habit ? t("edit") : t("add")}
        footer={
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button variant="primary" type="submit" form="habit-form" loading={save.isPending}>
              {tc("save")}
            </Button>
          </>
        }
      >
        <form id="habit-form" onSubmit={onSubmit} className="grid gap-4">
          {!habit && templates.length > 0 && (
            <div>
              <p className="mb-2 text-[13px] font-medium">{t("templates")}</p>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((tpl) => (
                  <button key={tpl.key} type="button" onClick={() => setD(fromTemplate(tpl))} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-[13px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text">
                    <Icon name={tpl.icon} className="size-3.5" />
                    {tpl.name}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[12px] text-text-3">{t("orCustom")}</p>
            </div>
          )}

          <Field label={t("name")} htmlFor="h-name" error={error}>
            <Input id="h-name" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder={t("namePlaceholder")} maxLength={60} autoFocus={!habit} />
          </Field>

          {auto ? (
            <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-[13px] text-text-2">{t("autoNote")}</p>
          ) : (
            <>
              <Field label={t("kind")}>
                <Segmented
                  label={t("kind")}
                  value={d.kind}
                  onChange={(v) => set("kind", v)}
                  options={[
                    { value: "check", label: t("kindCheck") },
                    { value: "count", label: t("kindCount") },
                  ]}
                />
              </Field>
              {d.kind === "count" && (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("target")} htmlFor="h-target">
                    <Input id="h-target" type="number" inputMode="numeric" min={1} max={100000} value={d.target} onChange={(e) => set("target", Number(e.target.value) || 1)} />
                  </Field>
                  <Field label={t("unit")} htmlFor="h-unit" hint={tc("optional")}>
                    <Input id="h-unit" value={d.unit} onChange={(e) => set("unit", e.target.value)} placeholder={t("unitPlaceholder")} maxLength={20} />
                  </Field>
                </div>
              )}

              <Field label={t("schedule")}>
                <Segmented
                  label={t("schedule")}
                  value={d.scheduleType}
                  onChange={(v) => set("scheduleType", v)}
                  options={[
                    { value: "daily", label: t("scheduleDaily") },
                    { value: "days", label: t("scheduleDays") },
                    { value: "weekly", label: t("scheduleWeekly") },
                  ]}
                />
              </Field>
              {d.scheduleType === "days" && (
                <div className="flex gap-1.5" role="group" aria-label={t("scheduleDays")}>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => {
                    const on = d.days.includes(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={on}
                        aria-label={t(`dayLong.${n}`)}
                        onClick={() => set("days", on ? d.days.filter((x) => x !== n) : [...d.days, n].sort())}
                        className={cn("grid size-9 place-items-center rounded-full border text-[13px] font-medium transition-colors", on ? "border-habit bg-habit-soft text-habit" : "border-border text-text-2 hover:bg-surface-2")}
                      >
                        {t(`dayShort.${n}`)}
                      </button>
                    );
                  })}
                </div>
              )}
              {d.scheduleType === "weekly" && (
                <Field label={t("timesPerWeek")} htmlFor="h-tpw">
                  <div className="flex gap-1.5" role="group" id="h-tpw">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button key={n} type="button" aria-pressed={d.timesPerWeek === n} onClick={() => set("timesPerWeek", n)} className={cn("grid size-9 place-items-center rounded-full border text-[13px] font-medium transition-colors", d.timesPerWeek === n ? "border-habit bg-habit-soft text-habit" : "border-border text-text-2 hover:bg-surface-2")}>
                        {n}
                      </button>
                    ))}
                  </div>
                </Field>
              )}
            </>
          )}

          <Field label={t("reminder")} htmlFor="h-remind" hint={d.reminderTime ? t("reminderHint") : tc("optional")}>
            <div className="flex gap-2">
              <Input id="h-remind" type="time" value={d.reminderTime} onChange={(e) => set("reminderTime", e.target.value)} className="max-w-40" />
              {d.reminderTime && (
                <Button type="button" variant="ghost" size="sm" onClick={() => set("reminderTime", "")}>
                  {tc("delete")}
                </Button>
              )}
            </div>
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <span className="text-[13px] font-medium">{t("color")}</span>
              <div className="flex gap-2" role="radiogroup" aria-label={t("color")}>
                {HABIT_COLOR_KEYS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={d.color === c} aria-label={c} onClick={() => set("color", c)} className={cn("size-7 rounded-full ring-offset-2 ring-offset-surface transition-shadow", HABIT_COLORS[c].solid, d.color === c && "ring-2 ring-text")} />
                ))}
              </div>
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <span className="text-[13px] font-medium">{t("icon")}</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("icon")}>
                {HABIT_ICONS.map((i) => (
                  <button key={i} type="button" role="radio" aria-checked={d.icon === i} aria-label={i} onClick={() => set("icon", i)} className={cn("grid size-9 place-items-center rounded-lg border transition-colors", d.icon === i ? `border-transparent ${HABIT_COLORS[d.color].tile}` : "border-border text-text-2 hover:bg-surface-2")}>
                    <Icon name={i} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

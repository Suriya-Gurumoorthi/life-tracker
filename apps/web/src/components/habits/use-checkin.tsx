"use client";
import type { CheckinRequest, HabitDTO } from "@life/core/habits";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { useCheckin } from "@/lib/queries";

/**
 * Check-in actions with feedback. Every change that finishes a day or removes
 * something comes with an Undo that puts the day back exactly as it was.
 */
export function useHabitCheckin() {
  const t = useTranslations("habits");
  const tc = useTranslations("common");
  const mutation = useCheckin();

  async function apply(habit: HabitDTO, req: CheckinRequest, opts: { toast?: boolean } = {}) {
    try {
      const res = await mutation.mutateAsync({ id: habit.id, ...req });
      if (!opts.toast) return res;
      const message = req.skip
        ? t("skipped", { name: habit.name })
        : req.value === 0
          ? t("cleared", { name: habit.name })
          : habit.kind === "count" && (req.value ?? habit.target) < habit.target
            ? t("checkedInCount", { name: habit.name, value: req.value ?? habit.target })
            : t("checkedIn", { name: habit.name });
      toast(message, {
        action: {
          label: tc("undo"),
          onClick: () => {
            const prev = res.before;
            const back: CheckinRequest = prev ? (prev.status === "skipped" ? { skip: true } : { value: prev.value }) : { value: 0 };
            mutation.mutate({ id: habit.id, date: req.date, ...back }, { onError: (e) => toast.error(errorMessage(e)) });
          },
        },
      });
      return res;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    }
  }

  return { apply, pending: mutation.isPending };
}

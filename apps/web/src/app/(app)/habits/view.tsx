"use client";
import type { HabitDTO } from "@life/core/habits";
import { Plus, Sparkles, Sprout } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { HabitDialog } from "@/components/habits/habit-dialog";
import { HabitRow } from "@/components/habits/habit-row";
import { ProgressRing } from "@/components/habits/progress-ring";
import { Page, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { useHabitDemo, useHabits, useReorderHabits } from "@/lib/queries";

export function HabitsView() {
  const t = useTranslations("habits");
  const [showArchived, setShowArchived] = React.useState(false);
  const { data, isLoading } = useHabits(showArchived);
  const reorder = useReorderHabits();
  const demo = useHabitDemo();
  const [edit, setEdit] = React.useState<{ open: boolean; habit: HabitDTO | null }>({ open: false, habit: null });

  const all = data?.habits ?? [];
  const active = all.filter((h) => !h.archived);
  const archived = all.filter((h) => h.archived);
  const dueToday = active.filter((h) => !h.paused && h.today.dueToday);
  const later = active.filter((h) => h.paused || !h.today.dueToday);
  const summary = data?.summary;

  function move(h: HabitDTO, dir: -1 | 1) {
    const ids = active.map((x) => x.id);
    const i = ids.indexOf(h.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    reorder.mutate(ids, { onError: (e) => toast.error(errorMessage(e)) });
  }

  const row = (h: HabitDTO) => <HabitRow key={h.id} habit={h} onEdit={(x) => setEdit({ open: true, habit: x })} onMove={(d) => move(h, d)} />;
  const openNew = () => setEdit({ open: true, habit: null });

  return (
    <Page>
      <PageHeader
        title={t("title")}
        description={isLoading ? " " : summary?.due ? t("summary", summary) : active.length ? t("summaryNone") : " "}
        actions={
          <Button variant="primary" size="sm" onClick={openNew}>
            <Plus />
            {t("add")}
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : active.length === 0 && archived.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Sprout />}
            title={t("empty")}
            description={t("emptyBody")}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="accent" onClick={openNew}>
                  <Plus />
                  {t("add")}
                </Button>
                <Button variant="secondary" loading={demo.isPending} onClick={() => demo.mutate(true, { onError: (e) => toast.error(errorMessage(e)) })}>
                  <Sparkles />
                  {t("sample")}
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-6">
          {summary && summary.due > 0 && (
            <Card className="flex items-center gap-4 p-4 sm:p-5">
              <ProgressRing done={summary.done} due={summary.due} size={64} label={t("summary", summary)} />
              <div>
                <p className="text-[15px] font-semibold">{summary.done === summary.due ? t("allDone") : t("summary", summary)}</p>
                <p className="mt-0.5 text-[13px] text-text-2">{t("skipHint")}</p>
              </div>
            </Card>
          )}

          {dueToday.length > 0 && <Card className="divide-y divide-border overflow-hidden">{dueToday.map(row)}</Card>}

          {later.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-wide text-text-3">{t("notToday")}</h2>
              <Card className="divide-y divide-border overflow-hidden">{later.map(row)}</Card>
            </section>
          )}

          {archived.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-wide text-text-3">{t("archived")}</h2>
              <Card className="divide-y divide-border overflow-hidden opacity-80">{archived.map(row)}</Card>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <Button variant="ghost" size="sm" onClick={() => setShowArchived((s) => !s)}>
              {showArchived ? t("hideArchived") : t("showArchived")}
            </Button>
            {data?.hasDemo && (
              <Button variant="ghost" size="sm" loading={demo.isPending} onClick={() => demo.mutate(false, { onError: (e) => toast.error(errorMessage(e)) })}>
                {t("removeSample")}
              </Button>
            )}
          </div>
        </div>
      )}
      <HabitDialog open={edit.open} habit={edit.habit} onOpenChange={(open) => setEdit((s) => ({ ...s, open }))} existingNames={all.map((h) => h.name)} />
    </Page>
  );
}

"use client";
import { todayIn } from "@life/core";
import { Bell, CalendarClock, CircleAlert, Flame, Tag } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { Amount } from "@/components/finance/amount";
import { relativeDay } from "@/lib/format";
import { useNotifications, type NotificationItem } from "@/lib/queries";
import { useShell } from "./shell-context";

const ICON = { bill_due: CalendarClock, review: Tag, over_budget: CircleAlert, habit_due: Flame } as const;

export function NotificationsButton() {
  const t = useTranslations("shell");
  const { data = [] } = useNotifications();
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`${t("notifications")}${data.length ? ` (${data.length})` : ""}`} className="relative">
          <Bell />
          {data.length > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-negative ring-2 ring-canvas" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] max-w-[calc(100vw-24px)]">
        <div className="border-b border-border px-4 py-3 text-[13px] font-semibold">{t("notifications")}</div>
        {data.length === 0 ? (
          <p className="px-4 py-8 text-center text-[13px] text-text-3">{t("noNotifications")}</p>
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto p-1">
            {data.map((n) => (
              <li key={n.id}>
                <NotificationRow n={n} onClick={() => setOpen(false)} />
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

function NotificationRow({ n, onClick }: { n: NotificationItem; onClick: () => void }) {
  const t = useTranslations("notifications");
  const { me } = useShell();
  const I = ICON[n.kind];
  const text =
    n.kind === "bill_due"
      ? t("bill_due", { label: String(n.params.label), isToday: String(n.params.isToday), when: relativeDay(String(n.params.dueDate), todayIn(me.settings.timeZone)).toLowerCase() })
      : n.kind === "review"
        ? t("review", { count: Number(n.params.count) })
        : n.kind === "habit_due"
          ? t("habit_due", { name: String(n.params.name), time: String(n.params.time) })
          : t("over_budget");
  return (
    <Link href={n.href} onClick={onClick} className="flex items-start gap-3 rounded-md px-3 py-2.5 hover:bg-surface-2">
      <span className={n.kind === "over_budget" ? "mt-0.5 text-negative" : n.kind === "review" ? "mt-0.5 text-warning" : n.kind === "habit_due" ? "mt-0.5 text-habit" : "mt-0.5 text-text-3"}>
        <I className="size-4" />
      </span>
      <span className="flex-1 text-[13px] leading-snug">{text}</span>
      {n.amountMinor != null && n.kind === "bill_due" && <Amount minor={-Math.abs(n.amountMinor)} className="text-[13px] text-text-2" />}
    </Link>
  );
}

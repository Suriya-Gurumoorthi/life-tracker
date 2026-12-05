"use client";
import { Command } from "cmdk";
import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import type { CategoryDTO } from "@life/core/finance";
import { CategoryIcon } from "@/components/icon";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/menu";
import { useCategories } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** Searchable category picker grouped by category group. */
export function CategoryPicker({
  value,
  onChange,
  trigger,
  kind,
  align = "start",
}: {
  value: string | null;
  onChange: (id: string) => void;
  trigger?: React.ReactNode;
  kind?: "expense" | "income";
  align?: "start" | "end";
}) {
  const t = useTranslations("category");
  const { data: cats = [] } = useCategories();
  const [open, setOpen] = React.useState(false);
  const current = cats.find((c) => c.id === value);
  const visible = cats.filter((c) => !c.hidden && (!kind || c.kind === kind || c.kind === "transfer" || c.slug === "uncategorised" || (kind === "income" && c.slug === "refund")));
  const groups = visible.reduce<Record<string, CategoryDTO[]>>((acc, c) => ((acc[c.group] ??= []).push(c), acc), {});

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {trigger ?? (
          <button type="button" className="flex h-9 w-full items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-left text-[14px] shadow-sm hover:border-border-strong">
            {current ? <CategoryIcon icon={current.icon} group={current.group} size="sm" /> : null}
            <span className={cn("flex-1 truncate", !current && "text-text-3")}>{current?.name ?? t("choose")}</span>
            <ChevronDown className="size-4 text-text-3" />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align={align} className="w-72">
        <Command loop className="flex max-h-[min(380px,60vh)] flex-col">
          <Command.Input autoFocus placeholder={t("search")} className="h-10 border-b border-border bg-transparent px-3 text-[14px] outline-none placeholder:text-text-3" />
          <Command.List className="overflow-y-auto p-1">
            <Command.Empty className="px-3 py-6 text-center text-[13px] text-text-3">{t("none")}</Command.Empty>
            {Object.entries(groups).map(([group, list]) => (
              <Command.Group key={group} heading={group} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-text-3">
                {list.map((c) => (
                  <Command.Item
                    key={c.id}
                    value={`${c.name} ${c.group}`}
                    onSelect={() => {
                      onChange(c.id);
                      setOpen(false);
                    }}
                    className="flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-[13px] data-[selected=true]:bg-surface-2"
                  >
                    <CategoryIcon icon={c.icon} group={c.group} size="sm" />
                    <span className="flex-1 truncate">{c.name}</span>
                    {c.id === value && <Check className="size-4 text-money" />}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** The category of a transaction as a small clickable pill. */
export function CategoryPill({ category, onClick, className }: { category: CategoryDTO | undefined; onClick?: () => void; className?: string }) {
  const t = useTranslations("category");
  const needsReview = !category || category.slug === "uncategorised";
  return (
    <span
      role={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border px-2 text-[12px]",
        needsReview ? "border-dashed border-warning/60 bg-warning-soft text-warning" : "border-border bg-surface text-text-2",
        onClick && "cursor-pointer hover:border-border-strong hover:text-text",
        className,
      )}
    >
      <span className="truncate">{needsReview ? t("needsCategory") : category.name}</span>
    </span>
  );
}

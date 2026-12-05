"use client";
import type { AccountDTO, CategoryDTO, TransactionDTO } from "@life/core/finance";
import { ArrowLeftRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { CategoryIcon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { Amount } from "./amount";

/** One transaction as a list row (used on Today, Overview and the mobile transaction list). */
export function TransactionRow({
  txn,
  category,
  account,
  meta,
  onClick,
  className,
}: {
  txn: TransactionDTO;
  category: CategoryDTO | undefined;
  account?: AccountDTO;
  meta?: string;
  onClick?: () => void;
  className?: string;
}) {
  const t = useTranslations("category");
  const review = !txn.transferGroupId && (!category || category.slug === "uncategorised");
  return (
    <button type="button" onClick={onClick} className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-2", className)}>
      {txn.transferGroupId ? (
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-text-2">
          <ArrowLeftRight className="size-4" />
        </span>
      ) : (
        <CategoryIcon icon={category?.icon} group={category?.group} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium leading-tight">{txn.merchant || txn.description}</span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-text-3">
          {review ? <span className="font-medium text-warning">{t("needsCategory")}</span> : <span>{txn.transferGroupId ? "Transfer" : category?.name}</span>}
          {(meta || account) && <span aria-hidden>·</span>}
          {meta ?? account?.name}
        </span>
      </span>
      <Amount minor={txn.amountMinor} className="text-[14px] font-medium" />
    </button>
  );
}

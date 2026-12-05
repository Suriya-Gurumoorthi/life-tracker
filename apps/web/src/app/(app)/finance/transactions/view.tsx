"use client";
import { todayIn } from "@life/core";
import type { CategoryDTO, TransactionDTO } from "@life/core/finance";
import { ArrowLeftRight, Plus, Search, Tag, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Amount } from "@/components/finance/amount";
import { CategoryPicker } from "@/components/finance/category-picker";
import { TransactionRow } from "@/components/finance/transaction-row";
import { CategoryIcon } from "@/components/icon";
import { Page, PageHeader } from "@/components/page-header";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, NativeSelect } from "@/components/ui/input";
import { Checkbox, EmptyState, Skeleton } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { longDate, money, relativeDay, shortDate } from "@/lib/format";
import { useBulkCategorise, useLookups, useTransactions, useUpdateTransaction, type TxnFilters } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function TransactionsView() {
  const t = useTranslations("txns");
  const shell = useShell();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const today = todayIn(shell.me.settings.timeZone);
  const { category, account, accounts } = useLookups();

  // Filters live in the URL so they survive reloads and can be linked to.
  const filters: TxnFilters = {
    q: params.get("q") ?? undefined,
    accountId: params.get("account") ?? undefined,
    categoryId: params.get("review") === "1" ? "none" : (params.get("category") ?? undefined),
    direction: (params.get("dir") as "in" | "out" | null) ?? undefined,
  };
  const setParam = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k === "category") p.delete("review");
    router.replace(`${pathname}${p.size ? `?${p}` : ""}`, { scroll: false });
  };

  const [q, setQ] = React.useState(filters.q ?? "");
  React.useEffect(() => {
    const id = setTimeout(() => {
      if ((filters.q ?? "") !== q.trim()) setParam("q", q.trim() || null);
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const query = useTransactions(filters);
  const items = React.useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const totals = query.data?.pages[0]?.totals;

  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  React.useEffect(() => setSelected(new Set()), [params]);
  const bulk = useBulkCategorise();
  const update = useUpdateTransaction();

  async function setCategory(txn: TransactionDTO, categoryId: string) {
    try {
      const r = await update.mutateAsync({ id: txn.id, categoryId, learn: true });
      const name = category.get(categoryId)?.name;
      toast.success(`${txn.merchant || txn.description} → ${name}`, { description: r.alsoUpdated ? t("learnedToo", { count: r.alsoUpdated }) : undefined });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function bulkSet(categoryId: string) {
    try {
      const r = await bulk.mutateAsync({ ids: [...selected], categoryId, learn: true });
      toast.success(t("bulkDone", { count: r.updated }), { description: r.alsoUpdated ? t("learnedToo", { count: r.alsoUpdated }) : undefined });
      setSelected(new Set());
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  // Group by date for the list.
  const groups = React.useMemo(() => {
    const m = new Map<string, TransactionDTO[]>();
    for (const x of items) (m.get(x.date) ?? m.set(x.date, []).get(x.date)!).push(x);
    return [...m.entries()];
  }, [items]);

  const reviewing = filters.categoryId === "none";
  const allSelected = items.length > 0 && items.every((x) => selected.has(x.id));

  return (
    <Page wide>
      <PageHeader
        title={t("title")}
        description={totals ? `${t("count", { count: totals.count })} · ${money(totals.inMinor)} in · ${money(Math.abs(totals.outMinor))} out` : " "}
        actions={
          <Button variant="primary" size="sm" onClick={() => shell.openTransaction(null)}>
            <Plus />
            {t("newTitle")}
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search")} className="pl-9" aria-label={t("search")} />
        </div>
        <NativeSelect value={filters.accountId ?? ""} onChange={(e) => setParam("account", e.target.value || null)} aria-label={t("account")} className="w-auto min-w-40">
          <option value="">{t("allAccounts")}</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </NativeSelect>
        <CategoryPicker
          value={filters.categoryId && filters.categoryId !== "none" ? filters.categoryId : null}
          onChange={(id) => setParam("category", id)}
          trigger={
            <button type="button" className="flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-3 text-[14px] shadow-sm hover:border-border-strong">
              {filters.categoryId && filters.categoryId !== "none" ? category.get(filters.categoryId)?.name : t("allCategories")}
            </button>
          }
        />
        <div className="flex h-9 items-center rounded-md border border-border bg-surface p-0.5 shadow-sm" role="radiogroup" aria-label="Direction">
          {(
            [
              [null, t("all")],
              ["out", t("out")],
              ["in", t("in")],
            ] as const
          ).map(([v, label]) => (
            <button key={label} role="radio" aria-checked={(filters.direction ?? null) === v} onClick={() => setParam("dir", v)} className={cn("h-full rounded px-2.5 text-[13px] text-text-2", (filters.direction ?? null) === v && "bg-surface-2 font-medium text-text")}>
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            const p = new URLSearchParams(params);
            p.delete("category");
            if (reviewing) p.delete("review");
            else p.set("review", "1");
            router.replace(`${pathname}?${p}`, { scroll: false });
          }}
          className={cn("flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] shadow-sm", reviewing ? "border-warning/50 bg-warning-soft font-medium text-warning" : "border-border bg-surface text-text-2 hover:border-border-strong")}
        >
          <Tag className="size-3.5" />
          {t("uncategorised")}
        </button>
        {(filters.q || filters.accountId || filters.categoryId || filters.direction) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ("");
              router.replace(pathname, { scroll: false });
            }}
          >
            <X />
            {t("clear")}
          </Button>
        )}
      </div>

      <Card className="overflow-hidden">
        {query.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={<Search />} title={t("empty")} />
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-[13.5px] md:table">
              <thead>
                <tr className="border-b border-border text-left text-[12px] text-text-3">
                  <th className="w-10 py-2.5 pl-4">
                    <Checkbox checked={allSelected ? true : selected.size ? "indeterminate" : false} onCheckedChange={(v) => setSelected(v === true ? new Set(items.map((x) => x.id)) : new Set())} aria-label="Select all" />
                  </th>
                  <th className="w-24 py-2.5 font-medium">{t("date")}</th>
                  <th className="py-2.5 font-medium">{t("description")}</th>
                  <th className="w-52 py-2.5 font-medium">{t("category")}</th>
                  <th className="w-40 py-2.5 font-medium">{t("account")}</th>
                  <th className="w-32 py-2.5 pr-5 text-right font-medium">{t("amount")}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((x) => {
                  const c = x.categoryId ? category.get(x.categoryId) : undefined;
                  return (
                    <tr key={x.id} className={cn("group border-b border-border/70 last:border-0 hover:bg-surface-2/60", selected.has(x.id) && "bg-money-soft/50 hover:bg-money-soft/60")}>
                      <td className="py-2 pl-4">
                        <Checkbox
                          checked={selected.has(x.id)}
                          onCheckedChange={(v) =>
                            setSelected((s) => {
                              const n = new Set(s);
                              if (v === true) n.add(x.id);
                              else n.delete(x.id);
                              return n;
                            })
                          }
                          aria-label={`Select ${x.description}`}
                        />
                      </td>
                      <td className="num py-2 text-text-2">{shortDate(x.date, today)}</td>
                      <td className="max-w-0 py-2 pr-4">
                        <button type="button" onClick={() => shell.openTransaction(x)} className="block w-full truncate text-left">
                          <span className="font-medium">{x.merchant || x.description}</span>
                          {x.merchant && x.merchant !== x.description && <span className="ml-2 text-text-3">{x.description}</span>}
                        </button>
                      </td>
                      <td className="py-2 pr-3">{x.transferGroupId ? <TransferPill /> : <InlineCategory txn={x} cat={c} onChange={(id) => setCategory(x, id)} />}</td>
                      <td className="truncate py-2 pr-3 text-text-2">{account.get(x.accountId)?.name}</td>
                      <td className="py-2 pr-5 text-right">
                        <Amount minor={x.amountMinor} className="font-medium" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Mobile list grouped by day */}
            <div className="md:hidden">
              {groups.map(([date, list]) => (
                <section key={date}>
                  <h3 className="flex justify-between border-b border-border bg-surface-2/70 px-4 py-1.5 text-[12px] font-medium text-text-2">
                    <span>{relativeDay(date, today) === shortDate(date, today) ? longDate(date) : relativeDay(date, today)}</span>
                    <Amount minor={list.reduce((s, x) => s + (x.transferGroupId ? 0 : x.amountMinor), 0)} className="text-text-3" colored={false} />
                  </h3>
                  <div className="px-2 py-1">
                    {list.map((x) => (
                      <TransactionRow key={x.id} txn={x} category={x.categoryId ? category.get(x.categoryId) : undefined} account={account.get(x.accountId)} onClick={() => shell.openTransaction(x)} />
                    ))}
                  </div>
                </section>
              ))}
            </div>

            {query.hasNextPage && (
              <div className="border-t border-border p-3 text-center">
                <Button variant="ghost" onClick={() => query.fetchNextPage()} loading={query.isFetchingNextPage}>
                  {t("loadMore")}
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 md:bottom-6">
          <div className="flex animate-pop items-center gap-2 rounded-xl border border-border bg-surface py-2 pl-4 pr-2 shadow-lg">
            <span className="text-[13px] font-medium">{t("selected", { count: selected.size })}</span>
            <CategoryPicker
              value={null}
              onChange={bulkSet}
              align="end"
              trigger={
                <Button variant="primary" size="sm" loading={bulk.isPending}>
                  <Tag />
                  {t("setCategory")}
                </Button>
              }
            />
            <Button variant="ghost" size="icon-sm" onClick={() => setSelected(new Set())} aria-label={t("clear")}>
              <X />
            </Button>
          </div>
        </div>
      )}
    </Page>
  );
}

function TransferPill() {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-surface-2 px-2 text-[12px] text-text-2">
      <ArrowLeftRight className="size-3" />
      Transfer
    </span>
  );
}

function InlineCategory({ txn, cat, onChange }: { txn: TransactionDTO; cat: CategoryDTO | undefined; onChange: (id: string) => void }) {
  const t = useTranslations("category");
  const review = !cat || cat.slug === "uncategorised";
  return (
    <CategoryPicker
      value={txn.categoryId}
      onChange={onChange}
      kind={txn.amountMinor > 0 ? "income" : "expense"}
      trigger={
        <button
          type="button"
          className={cn(
            "inline-flex h-7 max-w-full items-center gap-1.5 rounded-md border px-1.5 pr-2 text-[12.5px] transition-colors",
            review ? "border-dashed border-warning/60 bg-warning-soft text-warning" : "border-transparent text-text-2 hover:border-border hover:bg-surface",
          )}
        >
          {!review && <CategoryIcon icon={cat.icon} group={cat.group} size="sm" className="size-5" />}
          <span className="truncate">{review ? t("needsCategory") : cat.name}</span>
        </button>
      }
    />
  );
}

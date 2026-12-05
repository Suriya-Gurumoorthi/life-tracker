"use client";
import { ACCOUNT_KINDS, LIABILITY_KINDS, type AccountDTO, type AccountKind } from "@life/core/finance";
import { Banknote, CreditCard, Ellipsis, Landmark, PiggyBank, Plus, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Amount } from "@/components/finance/amount";
import { Page, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, MoneyInput, NativeSelect } from "@/components/ui/input";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { EmptyState, Meter, Skeleton } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { money, parseRupees, rupeesInput } from "@/lib/format";
import { useAccounts, useSaveAccount } from "@/lib/queries";

const KIND_ICON: Record<AccountKind, typeof Landmark> = { bank: Landmark, credit_card: CreditCard, cash: Banknote, wallet: Wallet, loan: PiggyBank, investment: TrendingUp, asset: TrendingUp };
const GROUPS: Array<{ key: "cash" | "credit" | "loans" | "investments"; kinds: AccountKind[] }> = [
  { key: "cash", kinds: ["bank", "cash", "wallet"] },
  { key: "credit", kinds: ["credit_card"] },
  { key: "loans", kinds: ["loan"] },
  { key: "investments", kinds: ["investment", "asset"] },
];

export function AccountsView() {
  const t = useTranslations("accounts");
  const { data: accounts, isLoading } = useAccounts();
  const [editing, setEditing] = React.useState<{ open: boolean; account: AccountDTO | null }>({ open: false, account: null });
  const save = useSaveAccount();

  const net = (accounts ?? []).reduce((s, a) => s + a.balanceMinor, 0);

  return (
    <Page>
      <PageHeader
        title={t("title")}
        description={accounts ? <>Net worth <span className="num font-medium text-text">{money(net)}</span></> : " "}
        actions={
          <Button variant="primary" size="sm" onClick={() => setEditing({ open: true, account: null })}>
            <Plus />
            {t("add")}
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : !accounts?.length ? (
        <Card>
          <EmptyState icon={<Landmark />} title={t("add")} description={t("empty")} action={<Button variant="accent" onClick={() => setEditing({ open: true, account: null })}>{t("add")}</Button>} />
        </Card>
      ) : (
        <div className="space-y-8">
          {GROUPS.map((g) => {
            const list = accounts.filter((a) => g.kinds.includes(a.kind));
            if (!list.length) return null;
            const total = list.reduce((s, a) => s + a.balanceMinor, 0);
            return (
              <section key={g.key}>
                <div className="mb-2 flex items-baseline justify-between px-1">
                  <h2 className="text-[13px] font-semibold text-text-2">{t(`groups.${g.key}`)}</h2>
                  <Amount minor={total} className="text-[13px] font-medium text-text-2" colored={false} />
                </div>
                <Card className="divide-y divide-border">
                  {list.map((a) => {
                    const I = KIND_ICON[a.kind];
                    const owed = Math.abs(Math.min(0, a.balanceMinor));
                    return (
                      <div key={a.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2 text-text-2">
                          <I className="size-[18px]" />
                        </span>
                        <Link href={`/finance/transactions?account=${a.id}`} className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-medium">
                            {a.name}
                            {a.last4 && <span className="num ml-1.5 text-text-3">•• {a.last4}</span>}
                          </p>
                          <p className="truncate text-[12.5px] text-text-3">
                            {[a.institution, t("txnCount", { count: a.transactionCount }), a.dueDay ? t("due", { day: a.dueDay }) : null].filter(Boolean).join(" · ")}
                          </p>
                          {a.kind === "credit_card" && a.creditLimitMinor ? (
                            <div className="mt-2 max-w-xs">
                              <Meter value={owed} max={a.creditLimitMinor} tone={owed / a.creditLimitMinor > 0.7 ? "warning" : "neutral"} />
                              <p className="mt-1 text-[11.5px] text-text-3">{t("limitUsed", { used: money(owed, { compact: true }), limit: money(a.creditLimitMinor, { compact: true }) })}</p>
                            </div>
                          ) : null}
                        </Link>
                        <Amount minor={a.balanceMinor} colored={false} className="text-[15px] font-semibold" />
                        <Menu>
                          <MenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label="More">
                              <Ellipsis />
                            </Button>
                          </MenuTrigger>
                          <MenuContent>
                            <MenuItem onSelect={() => setEditing({ open: true, account: a })}>{t("edit")}</MenuItem>
                            <MenuItem
                              destructive
                              onSelect={() =>
                                save.mutate(
                                  { id: a.id, archived: true },
                                  { onSuccess: () => toast(t("archived"), { action: { label: "Undo", onClick: () => save.mutate({ id: a.id, archived: false }) } }), onError: (e) => toast.error(errorMessage(e)) },
                                )
                              }
                            >
                              {t("archive")}
                            </MenuItem>
                          </MenuContent>
                        </Menu>
                      </div>
                    );
                  })}
                </Card>
              </section>
            );
          })}
        </div>
      )}

      <AccountDialog open={editing.open} account={editing.account} onOpenChange={(open) => setEditing((s) => ({ ...s, open }))} />
    </Page>
  );
}

function AccountDialog({ open, account, onOpenChange }: { open: boolean; account: AccountDTO | null; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("accounts");
  const tk = useTranslations("onboarding.kinds");
  const tc = useTranslations("common");
  const save = useSaveAccount();
  const [kind, setKind] = React.useState<AccountKind>("bank");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setKind(account?.kind ?? "bank");
      setError(null);
    }
  }, [open, account]);

  const liability = LIABILITY_KINDS.includes(kind);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const n = (k: string) => (s(k) ? Number(s(k)) : null);
    const body: Record<string, unknown> = {
      name: s("name"),
      kind,
      institution: s("institution") || null,
      aliases: s("aliases") ? s("aliases").split(",").map((x) => x.trim()).filter(Boolean) : [],
    };
    if (kind === "credit_card") {
      body.creditLimitMinor = s("limit") ? parseRupees(s("limit")) : null;
      body.dueDay = n("dueDay");
      body.statementDay = n("statementDay");
      body.last4 = s("last4") || null;
    }
    if (!account) body.openingBalanceMinor = parseRupees(s("balance") || "0") ?? 0;
    try {
      await save.mutateAsync(account ? { id: account.id, ...body } : body);
      toast.success(tc("saved"));
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={account ? t("edit") : t("add")}
        footer={
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button variant="primary" type="submit" form="account-form" loading={save.isPending}>
              {tc("save")}
            </Button>
          </>
        }
      >
        <form id="account-form" key={account?.id ?? "new"} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="a-name" className="sm:col-span-2">
            <Input id="a-name" name="name" defaultValue={account?.name} required placeholder="HDFC Savings" />
          </Field>
          <Field label="Type" htmlFor="a-kind">
            <NativeSelect id="a-kind" value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
              {ACCOUNT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {tk(k)}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t("institution")} htmlFor="a-inst">
            <Input id="a-inst" name="institution" defaultValue={account?.institution ?? ""} placeholder="HDFC Bank" />
          </Field>
          {!account && (
            <Field label={liability ? t("openingOwed") : t("openingBalance")} htmlFor="a-bal" className="sm:col-span-2">
              <MoneyInput id="a-bal" name="balance" placeholder="0" />
            </Field>
          )}
          {kind === "credit_card" && (
            <>
              <Field label={t("limit")} htmlFor="a-limit">
                <MoneyInput id="a-limit" name="limit" defaultValue={account?.creditLimitMinor ? rupeesInput(account.creditLimitMinor) : ""} />
              </Field>
              <Field label={t("last4")} htmlFor="a-last4">
                <Input id="a-last4" name="last4" defaultValue={account?.last4 ?? ""} inputMode="numeric" pattern="\d{4}" maxLength={4} />
              </Field>
              <Field label={t("statementDay")} htmlFor="a-stmt">
                <Input id="a-stmt" name="statementDay" type="number" min={1} max={31} defaultValue={account?.statementDay ?? ""} />
              </Field>
              <Field label={t("dueDay")} htmlFor="a-due">
                <Input id="a-due" name="dueDay" type="number" min={1} max={31} defaultValue={account?.dueDay ?? ""} />
              </Field>
            </>
          )}
          <Field label={t("aliases")} htmlFor="a-alias" hint={t("aliasesHint")} className="sm:col-span-2">
            <Input id="a-alias" name="aliases" defaultValue={account?.aliases.join(", ")} />
          </Field>
          {error && <p className="rounded-lg bg-negative-soft px-3 py-2 text-[13px] text-negative sm:col-span-2">{error}</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}

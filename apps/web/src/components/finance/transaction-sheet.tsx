"use client";
import { todayIn } from "@life/core";
import type { TransactionDTO } from "@life/core/finance";
import { Trash } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { CategoryPicker } from "@/components/finance/category-picker";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, MoneyInput, NativeSelect, Textarea } from "@/components/ui/input";
import { Badge, Checkbox, Tabs, TabsList, TabsTrigger } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api";
import { longDate, parseRupees, rupeesInput } from "@/lib/format";
import { useAccounts, useCreateTransaction, useDeleteTransaction, useRestoreTransaction, useUpdateTransaction } from "@/lib/queries";

type Kind = "expense" | "income" | "transfer";

/** Create or edit one transaction. Opens as a side sheet (full screen on phones). */
export function TransactionSheet({ open, transaction, onOpenChange }: { open: boolean; transaction: TransactionDTO | null; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("txns");
  const tc = useTranslations("common");
  const { me } = useShell();
  const { data: accounts = [] } = useAccounts();
  const create = useCreateTransaction();
  const update = useUpdateTransaction();
  const remove = useDeleteTransaction();
  const restore = useRestoreTransaction();

  const editing = Boolean(transaction);
  const [kind, setKind] = React.useState<Kind>("expense");
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [merchant, setMerchant] = React.useState("");
  const [accountId, setAccountId] = React.useState("");
  const [toAccountId, setToAccountId] = React.useState("");
  const [categoryId, setCategoryId] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState("");
  const [learn, setLearn] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const active = accounts.filter((a) => !a.archived);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setLearn(true);
    if (transaction) {
      setKind(transaction.transferGroupId ? "transfer" : transaction.amountMinor > 0 ? "income" : "expense");
      setAmount(rupeesInput(transaction.amountMinor));
      setDate(transaction.date);
      setDescription(transaction.description);
      setMerchant(transaction.merchant ?? "");
      setAccountId(transaction.accountId);
      setCategoryId(transaction.categoryId);
      setNotes(transaction.notes ?? "");
    } else {
      setKind("expense");
      setAmount("");
      setDate(todayIn(me.settings.timeZone));
      setDescription("");
      setMerchant("");
      setAccountId(active[0]?.id ?? "");
      setToAccountId(active[1]?.id ?? "");
      setCategoryId(null);
      setNotes("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, transaction]);

  const categoryChanged = editing && categoryId !== transaction?.categoryId;

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    const minor = parseRupees(amount);
    if (!minor) return setError(t("amount"));
    const signed = kind === "income" ? minor : -minor;
    try {
      if (transaction) {
        await update.mutateAsync({
          id: transaction.id,
          amountMinor: transaction.transferGroupId ? (transaction.amountMinor > 0 ? minor : -minor) : signed,
          date,
          description: description.trim() || merchant.trim() || "Transaction",
          merchant: merchant.trim() || null,
          categoryId,
          notes: notes.trim() || null,
          learn: categoryChanged ? learn : false,
        });
      } else {
        await create.mutateAsync({
          accountId,
          date,
          amountMinor: signed,
          description: description.trim() || (kind === "transfer" ? t("transferNote") : "Transaction"),
          merchant: merchant.trim() || null,
          categoryId: kind === "transfer" ? null : categoryId,
          notes: notes.trim() || null,
          transferAccountId: kind === "transfer" ? toAccountId : null,
        });
      }
      toast.success(tc("saved"));
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function onDelete() {
    if (!transaction) return;
    const id = transaction.id;
    await remove.mutateAsync(id);
    onOpenChange(false);
    toast(tc("deleted"), { action: { label: tc("undo"), onClick: () => restore.mutate(id) } });
  }

  const pending = create.isPending || update.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        variant="sheet"
        title={editing ? t("editTitle") : t("newTitle")}
        description={transaction ? longDate(transaction.date) : undefined}
        footer={
          <>
            {editing && (
              <Button variant="ghost" className="mr-auto text-negative hover:bg-negative-soft hover:text-negative" onClick={onDelete} loading={remove.isPending}>
                <Trash />
                {tc("delete")}
              </Button>
            )}
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {tc("cancel")}
            </Button>
            <Button variant="primary" type="submit" form="txn-form" loading={pending}>
              {editing ? tc("saveChanges") : tc("save")}
            </Button>
          </>
        }
      >
        <form id="txn-form" onSubmit={onSave} className="space-y-4">
          {!transaction?.transferGroupId && (
            <Tabs value={kind} onValueChange={(v) => setKind(v as Kind)}>
              <TabsList className="w-full">
                <TabsTrigger value="expense" className="flex-1">{t("expense")}</TabsTrigger>
                <TabsTrigger value="income" className="flex-1">{t("income")}</TabsTrigger>
                {!editing && <TabsTrigger value="transfer" className="flex-1">{t("transfer")}</TabsTrigger>}
              </TabsList>
            </Tabs>
          )}
          {transaction?.transferGroupId && <Badge>{t("transferNote")}</Badge>}

          <div className="grid grid-cols-[1.3fr_1fr] gap-3">
            <Field label={t("amount")} htmlFor="t-amount">
              <MoneyInput id="t-amount" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="h-11 text-[18px] font-medium" required autoFocus={!editing} />
            </Field>
            <Field label={t("date")} htmlFor="t-date">
              <Input id="t-date" type="date" value={date} max={todayIn(me.settings.timeZone)} onChange={(e) => setDate(e.target.value)} className="h-11" required />
            </Field>
          </div>

          <Field label={t("description")} htmlFor="t-desc">
            <Input id="t-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind === "income" ? "Salary" : "Dinner with friends"} />
          </Field>

          {kind !== "transfer" && (
            <Field label={t("merchant")} htmlFor="t-merchant">
              <Input id="t-merchant" value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Swiggy" />
            </Field>
          )}

          <div className={kind === "transfer" ? "grid grid-cols-2 gap-3" : ""}>
            <Field label={kind === "transfer" ? t("fromAccount") : t("account")} htmlFor="t-account">
              <NativeSelect id="t-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} disabled={editing}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {kind === "transfer" && !editing && (
              <Field label={t("toAccount")} htmlFor="t-to">
                <NativeSelect id="t-to" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                  {active
                    .filter((a) => a.id !== accountId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </NativeSelect>
              </Field>
            )}
          </div>

          {kind !== "transfer" && (
            <Field
              label={
                <span className="flex items-center gap-2">
                  {t("category")}
                  {transaction?.categorySource && !categoryChanged && <Badge tone="outline">{t(`catSource.${transaction.categorySource}`)}</Badge>}
                </span>
              }
            >
              <CategoryPicker value={categoryId} onChange={setCategoryId} kind={kind === "income" ? "income" : "expense"} />
            </Field>
          )}

          {categoryChanged && (transaction?.merchant || merchant) && (
            <label className="flex items-start gap-2.5 rounded-lg bg-surface-2 p-3 text-[13px]">
              <Checkbox checked={learn} onCheckedChange={(v) => setLearn(v === true)} className="mt-0.5" />
              <span>{t("learn", { merchant: merchant || transaction?.merchant || "" })}</span>
            </label>
          )}

          <Field label={t("notes")} htmlFor="t-notes">
            <Textarea id="t-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </Field>

          {transaction && (
            <p className="text-[12px] text-text-3">
              {t(`source.${transaction.source}`)}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-[13px] text-negative">
              {error}
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

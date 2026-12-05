"use client";
import type { ImportPreviewDTO } from "@life/core/finance";
import { CircleCheck, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Amount } from "@/components/finance/amount";
import { Page, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { ApiError, errorMessage } from "@/lib/api";
import { shortDate } from "@/lib/format";
import { useAccounts, useImportCommit, useImportPreview } from "@/lib/queries";
import { cn } from "@/lib/utils";

type Mapping = NonNullable<ImportPreviewDTO["mapping"]>;
type Result = { imported: number; duplicates: number; aiCategorised: number; needsReview: number };

const COLUMN_FIELDS = ["date", "description", "amount", "debit", "credit", "drCr", "balance"] as const;

export function ImportView() {
  const t = useTranslations("import");
  const { data: accounts = [] } = useAccounts();
  const [accountId, setAccountId] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [drag, setDrag] = React.useState(false);
  const [data, setData] = React.useState<ImportPreviewDTO | null>(null);
  const [mapping, setMapping] = React.useState<Mapping | null>(null);
  const [result, setResult] = React.useState<Result | null>(null);
  const preview = useImportPreview();
  const commit = useImportCommit();
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!accountId && accounts[0]) setAccountId(accounts.find((a) => a.kind === "bank")?.id ?? accounts[0].id);
  }, [accounts, accountId]);

  async function upload(file: File) {
    if (!accountId) return toast.error(t("pickAccount"));
    setUploading(true);
    setResult(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("accountId", accountId);
      const res = await fetch("/api/finance/import/upload", { method: "POST", body: form, credentials: "same-origin" });
      const json = await res.json();
      if (!res.ok) throw new ApiError(res.status, json.error?.code ?? "error", json.error?.message ?? "Upload failed");
      setData(json);
      setMapping(json.mapping);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  }

  // Re-run the preview whenever the mapping or account changes.
  const refresh = React.useCallback(
    (m: Mapping, acc: string) => {
      if (!data) return;
      preview.mutate({ uploadId: data.uploadId, accountId: acc, mapping: m }, { onSuccess: (d) => setData(d), onError: (e) => toast.error(errorMessage(e)) });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data?.uploadId],
  );

  function setField(field: (typeof COLUMN_FIELDS)[number] | "dateFormat", value: string) {
    if (!mapping) return;
    const next: Mapping = { ...mapping };
    if (field === "dateFormat") next.dateFormat = value as Mapping["dateFormat"];
    else if (field === "date" || field === "description") next[field] = Number(value);
    else next[field] = value === "" ? undefined : Number(value);
    setMapping(next);
    refresh(next, accountId);
  }

  async function onCommit() {
    if (!data || !mapping) return;
    try {
      setResult(await commit.mutateAsync({ uploadId: data.uploadId, accountId, mapping }));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  const fresh = data ? data.parsedCount - data.duplicateCount : 0;
  const step = result ? 2 : data ? 1 : 0;

  return (
    <Page>
      <PageHeader title={t("title")} description={t("desc")} />
      <ol className="mb-6 flex items-center gap-2 text-[12.5px]">
        {(["upload", "map", "review"] as const).map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className={cn("grid size-5 place-items-center rounded-full text-[11px] font-semibold", i <= step ? "bg-money text-white dark:text-[#04140d]" : "bg-surface-3 text-text-3")}>{i + 1}</span>
            <span className={i <= step ? "font-medium text-text" : "text-text-3"}>{t(`steps.${s}`)}</span>
            {i < 2 && <span className="mx-1 h-px w-6 bg-border" />}
          </li>
        ))}
      </ol>

      {result ? (
        <Card>
          <CardBody className="flex flex-col items-center px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-money-soft text-money-strong">
              <CircleCheck className="size-6" />
            </span>
            <p className="mt-4 text-[18px] font-semibold">{t("done", { count: result.imported })}</p>
            <p className="mt-1 text-[13.5px] text-text-2">{t("doneDetail", { dupes: result.duplicates, review: result.needsReview })}</p>
            <div className="mt-6 flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setData(null);
                  setMapping(null);
                  setResult(null);
                }}
              >
                {t("another")}
              </Button>
              <Button asChild variant="primary">
                <Link href={result.needsReview ? "/finance/transactions?review=1" : `/finance/transactions?account=${accountId}`}>{t("viewTxns")}</Link>
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <CardBody className="space-y-4 p-5">
              <Field label={t("account")} htmlFor="imp-account" className="sm:max-w-xs">
                <NativeSelect
                  id="imp-account"
                  value={accountId}
                  onChange={(e) => {
                    setAccountId(e.target.value);
                    if (mapping) refresh(mapping, e.target.value);
                  }}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  const f = e.dataTransfer.files[0];
                  if (f) void upload(f);
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
                  drag ? "border-money bg-money-soft/40" : "border-border hover:border-border-strong hover:bg-surface-2/50",
                )}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,.xls,.xlsx,text/csv"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = "";
                  }}
                />
                {uploading ? <LoaderCircle className="size-6 animate-spin text-text-3" /> : data ? <FileSpreadsheet className="size-6 text-money" /> : <Upload className="size-6 text-text-3" />}
                <p className="mt-3 text-[14px] font-medium">{data ? data.fileName : t("drop")}</p>
                <p className="mt-1 text-[12.5px] text-text-3">{t("dropHint")}</p>
              </label>
            </CardBody>
          </Card>

          {data && mapping && (
            <Card>
              <CardHeader title={t("mapping")} description={t("mappingDesc")} />
              <CardBody>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {COLUMN_FIELDS.map((f) => (
                    <Field key={f} label={t(f)} htmlFor={`map-${f}`}>
                      <NativeSelect id={`map-${f}`} value={mapping[f] ?? ""} onChange={(e) => setField(f, e.target.value)}>
                        {f !== "date" && f !== "description" && <option value="">{t("none")}</option>}
                        {data.headers.map((h, i) => (
                          <option key={i} value={i}>
                            {h || `Column ${i + 1}`}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                  ))}
                  <Field label={t("dateFormat")} htmlFor="map-df">
                    <NativeSelect id="map-df" value={mapping.dateFormat} onChange={(e) => setField("dateFormat", e.target.value)}>
                      <option value="DMY">DD/MM/YYYY</option>
                      <option value="MDY">MM/DD/YYYY</option>
                      <option value="YMD">YYYY-MM-DD</option>
                    </NativeSelect>
                  </Field>
                </div>
              </CardBody>
            </Card>
          )}

          {data && (
            <Card className="overflow-hidden">
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    {t("preview")}
                    {preview.isPending && <LoaderCircle className="size-3.5 animate-spin text-text-3" />}
                  </span>
                }
                description={t("previewDesc", { count: data.parsedCount, dupes: data.duplicateCount })}
                action={
                  <Button variant="accent" size="sm" disabled={!fresh || !mapping} loading={commit.isPending} onClick={onCommit}>
                    {t("commit", { count: fresh })}
                  </Button>
                }
              />
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-[13px]">
                  <tbody>
                    {data.preview.map((r, i) => (
                      <tr key={i} className={cn("border-t border-border", r.duplicate && "opacity-50")}>
                        <td className="num whitespace-nowrap py-2 pl-5 pr-3 text-text-2">{shortDate(r.date)}</td>
                        <td className="max-w-0 py-2 pr-3">
                          <p className="truncate font-medium">{r.merchant}</p>
                          <p className="truncate text-[12px] text-text-3">{r.description}</p>
                        </td>
                        <td className="whitespace-nowrap py-2 pr-3">{r.duplicate ? <Badge tone="outline">{t("duplicate")}</Badge> : r.categoryName ? <Badge>{r.categoryName}</Badge> : null}</td>
                        <td className="whitespace-nowrap py-2 pr-5 text-right">
                          <Amount minor={r.amountMinor} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}

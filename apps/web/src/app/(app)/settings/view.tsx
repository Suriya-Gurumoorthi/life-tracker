"use client";
import { Download, Monitor, Moon, Sun, Trash } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Page, PageHeader } from "@/components/page-header";
import { useTheme } from "@/components/providers";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, Input, MoneyInput, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/misc";
import { del, errorMessage } from "@/lib/api";
import { parseRupees, rupeesInput } from "@/lib/format";
import { keys, useAiCalls, useDemoData, useDemoState, useLookups, useMe, useRules, useUpdateSettings } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

export function SettingsView() {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const shell = useShell();
  const { data: me = shell.me } = useMe();
  const update = useUpdateSettings();
  const [name, setName] = React.useState(me.name);
  const [payday, setPayday] = React.useState(String(me.settings.paydayOfMonth));
  const [buffer, setBuffer] = React.useState(rupeesInput(me.settings.bufferMinor));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await update.mutateAsync({ name: name.trim(), paydayOfMonth: Number(payday), bufferMinor: parseRupees(buffer) ?? 0 });
      toast.success(tc("saved"));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  return (
    <Page>
      <PageHeader title={t("title")} />
      <div className="space-y-4">
        <Card>
          <CardHeader title={`${t("profile")} & ${t("cycle").toLowerCase()}`} />
          <CardBody>
            <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
              <Field label={t("name")} htmlFor="s-name">
                <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label={t("email")} htmlFor="s-email">
                <Input id="s-email" value={me.email} disabled />
              </Field>
              <Field label={t("payday")} htmlFor="s-payday">
                <NativeSelect id="s-payday" value={payday} onChange={(e) => setPayday(e.target.value)}>
                  {Array.from({ length: 31 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {t("dayOfMonth", { day: i + 1 })}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t("buffer")} htmlFor="s-buffer">
                <MoneyInput id="s-buffer" value={buffer} onChange={(e) => setBuffer(e.target.value)} />
              </Field>
              <div className="sm:col-span-2">
                <Button type="submit" variant="primary" loading={update.isPending}>
                  {tc("saveChanges")}
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <AppearanceCard />
        <RulesCard />
        <DataCard />
        <AiCard provider={me.ai.provider} configured={me.ai.configured} />
      </div>
    </Page>
  );
}

function AppearanceCard() {
  const t = useTranslations("shell");
  const ts = useTranslations("settings");
  const { theme, setTheme } = useTheme();
  return (
    <Card>
      <CardHeader title={ts("appearance")} />
      <CardBody>
        <div className="grid grid-cols-3 gap-2 sm:max-w-md" role="radiogroup" aria-label={t("theme")}>
          {(
            [
              ["light", Sun, t("themeLight")],
              ["dark", Moon, t("themeDark")],
              ["system", Monitor, t("themeSystem")],
            ] as const
          ).map(([v, I, label]) => (
            <button key={v} role="radio" aria-checked={theme === v} onClick={() => setTheme(v)} className={cn("flex flex-col items-center gap-2 rounded-lg border p-3 text-[13px] transition-colors", theme === v ? "border-money bg-money-soft/40 font-medium" : "border-border hover:bg-surface-2")}>
              <I className="size-5 text-text-2" />
              {label}
            </button>
          ))}
        </div>
      </CardBody>
    </Card>
  );
}

function RulesCard() {
  const t = useTranslations("settings");
  const { data: rules = [] } = useRules();
  const { category } = useLookups();
  const qc = useQueryClient();
  return (
    <Card>
      <CardHeader title={t("rules")} description={t("rulesDesc")} />
      <CardBody className="px-0 pb-2">
        {rules.length === 0 ? (
          <p className="px-5 pb-3 text-[13px] text-text-3">{t("noRules")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rules.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-[13.5px]">
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{r.match}</span>
                  <span className="text-text-3"> → </span>
                  {category.get(r.categoryId)?.name ?? "—"}
                </span>
                {r.source === "learned" && <Badge>{t("learned")}</Badge>}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Delete rule"
                  onClick={async () => {
                    await del(`/finance/rules/${r.id}`);
                    await qc.invalidateQueries({ queryKey: keys.rules });
                  }}
                >
                  <Trash />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function DataCard() {
  const t = useTranslations("settings");
  const { data: demo } = useDemoState();
  const { load, remove } = useDemoData();
  return (
    <Card>
      <CardHeader title={t("data")} />
      <CardBody className="space-y-5">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary" size="sm">
            <a href="/api/export" download>
              <Download />
              {t("exportJson")}
            </a>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <a href="/api/export/transactions.csv" download>
              <Download />
              {t("exportCsv")}
            </a>
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-2/60 p-3.5">
          <div>
            <p className="text-[13.5px] font-medium">{t("demo")}</p>
            <p className="text-[12.5px] text-text-2">{demo?.loaded ? t("demoLoaded") : t("demoNotLoaded")}</p>
          </div>
          {demo?.loaded ? (
            <Button variant="secondary" size="sm" loading={remove.isPending} onClick={() => remove.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) })}>
              {t("removeDemo")}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" loading={load.isPending} onClick={() => load.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) })}>
              {t("loadDemo")}
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

function AiCard({ provider, configured }: { provider: string; configured: boolean }) {
  const t = useTranslations("settings");
  const { data: calls = [] } = useAiCalls();
  return (
    <Card>
      <CardHeader title={t("ai")} description={t("aiPrivacy")} />
      <CardBody className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 text-[13px] sm:max-w-sm">
          <dt className="text-text-2">{t("aiProvider")}</dt>
          <dd className="font-medium capitalize">{provider}</dd>
          <dt className="text-text-2">{t("aiStatus")}</dt>
          <dd>{configured ? <Badge tone="money">{t("aiOn")}</Badge> : <Badge tone="warning">{t("aiOff")}</Badge>}</dd>
        </dl>
        <div>
          <p className="mb-2 text-[13px] font-medium">{t("aiLog")}</p>
          {calls.length === 0 ? (
            <p className="text-[13px] text-text-3">{t("aiLogEmpty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-[12.5px]">
                <tbody>
                  {calls.slice(0, 20).map((c) => (
                    <tr key={c.id} className="border-t border-border first:border-0">
                      <td className="px-3 py-2 font-medium">{c.task}</td>
                      <td className="px-3 py-2 text-text-2">{c.servedModel ?? c.model}</td>
                      <td className="px-3 py-2">
                        <Badge tone={c.status === "ok" ? "money" : "negative"}>{c.status}</Badge>
                      </td>
                      <td className="num px-3 py-2 text-right text-text-3">{c.latencyMs != null ? `${c.latencyMs} ms` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

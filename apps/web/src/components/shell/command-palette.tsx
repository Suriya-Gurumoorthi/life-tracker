"use client";
import * as D from "@radix-ui/react-dialog";
import { MODULES } from "@life/core";
import { Command } from "cmdk";
import { ArrowRight, Flame, Moon, Plus, Search, Sparkles, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Icon } from "@/components/icon";
import { useTheme } from "@/components/providers";
import { useShell } from "./shell-context";

const item = "flex h-10 cursor-default items-center gap-3 rounded-md px-3 text-[14px] text-text-2 data-[selected=true]:bg-surface-2 data-[selected=true]:text-text";
const group = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-text-3";

/** ⌘K: jump anywhere, run an action, or search transactions. Pages come from module manifests. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations();
  const router = useRouter();
  const shell = useShell();
  const { resolved, setTheme } = useTheme();
  const [q, setQ] = React.useState("");

  React.useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const pages = [
    { href: "/today", icon: "sunrise", label: t("nav.today") },
    ...MODULES.filter((m) => m.status === "active").flatMap((m) => m.navigation.map((n) => ({ href: n.href, icon: n.icon, label: `${t(m.nameKey)} · ${t(n.labelKey)}` }))),
    { href: "/assistant", icon: "sparkles", label: t("nav.assistant") },
    { href: "/settings", icon: "settings", label: t("nav.settings") },
  ];

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-in" />
        <D.Content className="fixed left-1/2 top-[10vh] z-50 w-[calc(100vw-24px)] max-w-[600px] -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-lg outline-none data-[state=open]:animate-pop">
          <D.Title className="sr-only">{t("palette.placeholder")}</D.Title>
          <D.Description className="sr-only">{t("palette.placeholder")}</D.Description>
          <Command loop>
            <div className="flex items-center gap-2 border-b border-border px-4">
              <Search className="size-4 text-text-3" />
              <Command.Input value={q} onValueChange={setQ} autoFocus placeholder={t("palette.placeholder")} className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-text-3" />
            </div>
            <Command.List className="max-h-[min(420px,60vh)] overflow-y-auto p-2">
              <Command.Empty className="py-10 text-center text-[13px] text-text-3">{t("palette.empty")}</Command.Empty>
              {q.trim().length > 1 && (
                <Command.Group heading={t("nav.finance.transactions")} className={group}>
                  <Command.Item value={`search ${q}`} className={item} onSelect={() => run(() => router.push(`/finance/transactions?q=${encodeURIComponent(q.trim())}`))}>
                    <Search className="size-4" />
                    {t("palette.searchTxns", { q: q.trim() })}
                  </Command.Item>
                  {/\d/.test(q) && (
                    <Command.Item value={`add ${q}`} className={item} onSelect={() => run(() => shell.openQuickAdd(q.trim()))}>
                      <Plus className="size-4" />
                      {t("quickAdd.title")}: “{q.trim()}”
                    </Command.Item>
                  )}
                </Command.Group>
              )}
              <Command.Group heading={t("palette.actions")} className={group}>
                <Command.Item className={item} onSelect={() => run(() => shell.openQuickAdd())}>
                  <Plus className="size-4" />
                  {t("palette.addTxn")}
                </Command.Item>
                <Command.Item className={item} onSelect={() => run(() => router.push("/habits"))}>
                  <Flame className="size-4" />
                  {t("palette.checkin")}
                </Command.Item>
                <Command.Item className={item} onSelect={() => run(() => router.push("/finance/import"))}>
                  <Upload className="size-4" />
                  {t("palette.import")}
                </Command.Item>
                <Command.Item className={item} onSelect={() => run(() => router.push(q.trim() ? `/assistant?q=${encodeURIComponent(q.trim())}` : "/assistant"))}>
                  <Sparkles className="size-4" />
                  {t("palette.ask")}
                </Command.Item>
                <Command.Item className={item} onSelect={() => run(() => setTheme(resolved === "dark" ? "light" : "dark"))}>
                  <Moon className="size-4" />
                  {t("palette.toggleTheme")}
                </Command.Item>
              </Command.Group>
              <Command.Group heading={t("palette.pages")} className={group}>
                {pages.map((p) => (
                  <Command.Item key={p.href} value={p.label} className={item} onSelect={() => run(() => router.push(p.href))}>
                    <Icon name={p.icon} />
                    {p.label}
                    <ArrowRight className="ml-auto size-3.5 opacity-0 [[data-selected=true]_&]:opacity-60" />
                  </Command.Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

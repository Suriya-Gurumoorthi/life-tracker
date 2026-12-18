"use client";
import { MODULES } from "@life/core";
import type { MeDTO, TransactionDTO } from "@life/core/finance";
import { ChevronsUpDown, LogOut, Menu as MenuIcon, Monitor, Moon, Plus, Search, Settings, Sparkles, Sun, Sunrise } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { useTheme } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Kbd } from "@/components/ui/misc";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";
import { NotificationsButton } from "./notifications";
import { QuickAddDialog } from "./quick-add";
import { ShellContext, type ShellApi } from "./shell-context";
import { TransactionSheet } from "@/components/finance/transaction-sheet";

function isActive(pathname: string, href: string) {
  if (href === "/finance") return pathname === "/finance";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ me, children }: { me: MeDTO; children: React.ReactNode }) {
  const [quickAdd, setQuickAdd] = React.useState<{ open: boolean; text: string }>({ open: false, text: "" });
  const [txn, setTxn] = React.useState<{ open: boolean; value: TransactionDTO | null }>({ open: false, value: null });
  const [palette, setPalette] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const pathname = usePathname();

  const api = React.useMemo<ShellApi>(
    () => ({
      me,
      openQuickAdd: (text = "") => setQuickAdd({ open: true, text }),
      openTransaction: (value = null) => setTxn({ open: true, value }),
      openPalette: () => setPalette(true),
    }),
    [me],
  );

  // Global shortcuts: ⌘K / Ctrl+K palette, "n" to add (when not typing).
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName));
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setQuickAdd({ open: true, text: "" });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => setMoreOpen(false), [pathname]);

  return (
    <ShellContext.Provider value={api}>
      <React.Suspense>
        <AddFromUrl onOpen={() => setQuickAdd({ open: true, text: "" })} />
      </React.Suspense>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-md">
        Skip to content
      </a>
      <div className="min-h-svh md:grid md:grid-cols-[248px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-svh flex-col border-r border-border bg-canvas md:flex">
          <SidebarContent me={me} pathname={pathname} />
        </aside>
        <div className="flex min-w-0 flex-col">
          <TopBar onSearch={() => setPalette(true)} onAdd={() => setQuickAdd({ open: true, text: "" })} />
          <main id="main" className="min-w-0 flex-1">
            {children}
          </main>
        </div>
      </div>
      <MobileTabBar pathname={pathname} onAdd={() => setQuickAdd({ open: true, text: "" })} onMore={() => setMoreOpen(true)} />

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent title="Menu" hideTitle variant="sheet" className="p-0">
          <div className="-mx-5 -mb-5 -mt-2 flex h-full flex-col">
            <SidebarContent me={me} pathname={pathname} />
          </div>
        </DialogContent>
      </Dialog>

      <QuickAddDialog open={quickAdd.open} initialText={quickAdd.text} onOpenChange={(open) => setQuickAdd((q) => ({ ...q, open }))} onDetailed={() => { setQuickAdd({ open: false, text: "" }); setTxn({ open: true, value: null }); }} />
      <TransactionSheet open={txn.open} transaction={txn.value} onOpenChange={(open) => setTxn((s) => ({ ...s, open }))} />
      <CommandPalette open={palette} onOpenChange={setPalette} />
    </ShellContext.Provider>
  );
}

/** Supports the PWA shortcut and links like /finance?add=1. */
function AddFromUrl({ onOpen }: { onOpen: () => void }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  React.useEffect(() => {
    if (params.get("add") === "1") {
      onOpen();
      router.replace(pathname);
    }
  }, [params, onOpen, router, pathname]);
  return null;
}

function NavLink({ href, icon, label, active, badge, muted }: { href: string; icon: string; label: string; active: boolean; badge?: React.ReactNode; muted?: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors",
        active ? "bg-surface font-medium text-text shadow-sm ring-1 ring-border" : "text-text-2 hover:bg-surface-2 hover:text-text",
        muted && "text-text-3",
      )}
    >
      <Icon name={icon} className={cn("size-[17px]", active ? "text-money" : "text-text-3 group-hover:text-text-2")} />
      <span className="truncate">{label}</span>
      {badge && <span className="ml-auto">{badge}</span>}
    </Link>
  );
}

function SidebarContent({ me, pathname }: { me: MeDTO; pathname: string }) {
  const t = useTranslations();
  const finance = MODULES.find((m) => m.key === "finance")!;
  const soon = MODULES.filter((m) => m.status === "coming_soon");
  const live = MODULES.filter((m) => m.status === "active" && m.key !== "finance");
  const dot: Record<string, string> = { habit: "bg-habit", meds: "bg-meds", health: "bg-health", money: "bg-money", journal: "bg-text-3" };
  return (
    <>
      <div className="flex h-14 items-center px-4">
        <Link href="/today" className="rounded-md outline-offset-4">
          <Logo />
        </Link>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4 pt-2" aria-label="Main">
        <div className="space-y-0.5">
          <NavLink href="/today" icon="sunrise" label={t("nav.today")} active={isActive(pathname, "/today")} />
          <NavLink href="/assistant" icon="sparkles" label={t("nav.assistant")} active={isActive(pathname, "/assistant")} />
        </div>
        <div>
          <p className="mb-1.5 flex items-center gap-2 px-2.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-text-3">
            <span className="size-1.5 rounded-full bg-money" />
            {t(finance.nameKey)}
          </p>
          <div className="space-y-0.5">
            {finance.navigation.map((n) => (
              <NavLink key={n.href} href={n.href} icon={n.icon} label={t(n.labelKey)} active={isActive(pathname, n.href)} />
            ))}
          </div>
        </div>
        {live.map((m) => (
          <div key={m.key}>
            <p className="mb-1.5 flex items-center gap-2 px-2.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-text-3">
              <span className={cn("size-1.5 rounded-full", dot[m.accent] ?? "bg-text-3")} />
              {t(m.nameKey)}
            </p>
            <div className="space-y-0.5">
              {m.navigation.map((n) => (
                <NavLink key={n.href} href={n.href} icon={n.icon} label={t(n.labelKey)} active={isActive(pathname, n.href)} />
              ))}
            </div>
          </div>
        ))}
        {soon.length > 0 && (
        <div>
          <p className="mb-1.5 px-2.5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-text-3">{t("shell.lifeAreas")}</p>
          <div className="space-y-0.5">
            {soon.map((m) => (
              <NavLink
                key={m.key}
                href={`/m/${m.key}`}
                icon={m.icon}
                label={t(m.nameKey)}
                active={isActive(pathname, `/m/${m.key}`)}
                muted
                badge={<span className="rounded-full border border-border px-1.5 py-px text-[10.5px] font-medium text-text-3">{t("modules.comingSoon")}</span>}
              />
            ))}
          </div>
        </div>
        )}
      </nav>
      <div className="space-y-1 border-t border-border p-3">
        <NavLink href="/settings" icon="settings" label={t("nav.settings")} active={isActive(pathname, "/settings")} />
        <UserMenu me={me} />
      </div>
    </>
  );
}

function UserMenu({ me }: { me: MeDTO }) {
  const t = useTranslations("shell");
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const initials = me.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <Menu>
      <MenuTrigger className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-surface-2 data-[state=open]:bg-surface-2">
        {me.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.image} alt="" className="size-7 rounded-full" />
        ) : (
          <span className="grid size-7 place-items-center rounded-full bg-money-soft text-[11px] font-semibold text-money-strong">{initials}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{me.name}</span>
          <span className="block truncate text-[11.5px] text-text-3">{me.email}</span>
        </span>
        <ChevronsUpDown className="size-3.5 text-text-3" />
      </MenuTrigger>
      <MenuContent align="start" side="top" className="w-56">
        <MenuLabel>{t("theme")}</MenuLabel>
        {(
          [
            ["light", Sun, t("themeLight")],
            ["dark", Moon, t("themeDark")],
            ["system", Monitor, t("themeSystem")],
          ] as const
        ).map(([value, I, label]) => (
          <MenuItem key={value} onSelect={() => setTheme(value)}>
            <I className="size-4 text-text-3" />
            {label}
            {theme === value && <span className="ml-auto size-1.5 rounded-full bg-money" />}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem asChild>
          <Link href="/settings">
            <Settings className="size-4 text-text-3" />
            Settings
          </Link>
        </MenuItem>
        <MenuItem
          destructive
          onSelect={async () => {
            await authClient.signOut();
            router.replace("/sign-in");
            router.refresh();
          }}
        >
          <LogOut className="size-4" />
          {t("signOut")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function TopBar({ onSearch, onAdd }: { onSearch: () => void; onAdd: () => void }) {
  const t = useTranslations("shell");
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-canvas/85 px-4 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70 sm:px-6 lg:px-8">
      <Link href="/today" className="md:hidden">
        <Logo withName={false} />
      </Link>
      <button
        type="button"
        onClick={onSearch}
        className="hidden h-9 w-full max-w-[420px] items-center gap-2 rounded-md border border-border bg-surface px-3 text-[13.5px] text-text-3 shadow-sm transition-colors hover:border-border-strong md:flex"
      >
        <Search className="size-4" />
        {t("search")}
        <span className="ml-auto flex gap-0.5">
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onSearch} aria-label={t("search")}>
          <Search />
        </Button>
        <NotificationsButton />
        <Button variant="accent" className="ml-1 hidden md:inline-flex" onClick={onAdd}>
          <Plus />
          {t("addTransaction")}
          <Kbd className="ml-1 border-white/25 bg-white/15 text-white/85 dark:border-black/20 dark:bg-black/10 dark:text-black/70">N</Kbd>
        </Button>
      </div>
    </header>
  );
}

function MobileTabBar({ pathname, onAdd, onMore }: { pathname: string; onAdd: () => void; onMore: () => void }) {
  const t = useTranslations("nav");
  const tm = useTranslations("modules");
  const tabs = [
    { href: "/today", icon: Sunrise, label: t("today") },
    { href: "/finance", icon: null, iconName: "wallet", label: t("finance.overview") },
    { href: "/habits", icon: null, iconName: "flame", label: t("habits.today") },
  ];
  const right = [{ href: "/assistant", icon: Sparkles, label: t("assistant") }];
  const item = (active: boolean) => cn("flex flex-1 flex-col items-center justify-center gap-0.5 pt-1.5 text-[10.5px] font-medium", active ? "text-text" : "text-text-3");
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(60px+env(safe-area-inset-bottom))] items-stretch border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden" aria-label="Tabs">
      {tabs.map((tab) => {
        const active = tab.href === "/finance" ? pathname.startsWith("/finance") : isActive(pathname, tab.href);
        return (
          <Link key={tab.href} href={tab.href} className={item(active)} aria-current={active ? "page" : undefined}>
            {tab.icon ? <tab.icon className={cn("size-[22px]", active && "text-money")} /> : <Icon name={tab.iconName} className={cn("size-[22px]", active && (tab.href === "/habits" ? "text-habit" : "text-money"))} />}
            {tab.href === "/finance" ? tm("finance") : tab.label}
          </Link>
        );
      })}
      <div className="flex flex-1 items-center justify-center">
        <button type="button" onClick={onAdd} aria-label={t("add")} className="grid size-12 -translate-y-2 place-items-center rounded-full bg-money text-white shadow-md transition-transform active:scale-95 dark:text-[#04140d]">
          <Plus className="size-6" />
        </button>
      </div>
      {right.map((tab) => {
        const active = isActive(pathname, tab.href);
        return (
          <Link key={tab.href} href={tab.href} className={item(active)} aria-current={active ? "page" : undefined}>
            <tab.icon className={cn("size-[22px]", active && "text-money")} />
            {tab.label}
          </Link>
        );
      })}
      <button type="button" onClick={onMore} className={item(false)}>
        <MenuIcon className="size-[22px]" />
        {t("more")}
      </button>
    </nav>
  );
}


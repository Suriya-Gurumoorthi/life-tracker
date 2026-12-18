import { MODULES } from "@life/core";
import type { MeDTO } from "@life/core/finance";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import { IntlProvider, useTranslations } from "next-intl";
import { AccountsView } from "@/app/(app)/finance/accounts/view";
import { BudgetsView } from "@/app/(app)/finance/budgets/view";
import { GoalsView } from "@/app/(app)/finance/goals/view";
import { ImportView } from "@/app/(app)/finance/import/view";
import { SubscriptionsView } from "@/app/(app)/finance/subscriptions/view";
import { TransactionsView } from "@/app/(app)/finance/transactions/view";
import { OverviewView } from "@/app/(app)/finance/view";
import { AssistantView } from "@/app/(app)/assistant/view";
import { SettingsView } from "@/app/(app)/settings/view";
import { HabitDetailView } from "@/app/(app)/habits/[id]/view";
import { HabitsView } from "@/app/(app)/habits/view";
import { TodayView } from "@/app/(app)/today/view";
import { Icon } from "@/components/icon";
import { Page } from "@/components/page-header";
import { Providers } from "@/components/providers";
import { AppShell } from "@/components/shell/app-shell";
import messages from "../messages/en.json";
import meJ from "./fixtures/me.json";
import { installMockApi } from "./mock-api";
import { useLocation } from "./shims/router";

installMockApi();
const me = { ...(meJ as MeDTO), email: "you@example.com" };

const ROUTES: Record<string, React.ComponentType> = {
  "/today": TodayView,
  "/finance": OverviewView,
  "/finance/transactions": TransactionsView,
  "/finance/accounts": AccountsView,
  "/finance/budgets": BudgetsView,
  "/finance/goals": GoalsView,
  "/finance/subscriptions": SubscriptionsView,
  "/finance/import": ImportView,
  "/habits": HabitsView,
  "/assistant": AssistantView,
  "/settings": SettingsView,
};

function ComingSoon({ moduleKey }: { moduleKey: string }) {
  const t = useTranslations();
  const mod = MODULES.find((m) => m.key === moduleKey) ?? MODULES[1]!;
  const name = t(mod.nameKey);
  const tone = { habit: "bg-habit-soft text-habit", meds: "bg-meds-soft text-meds", health: "bg-health-soft text-health", money: "bg-money-soft text-money", journal: "bg-surface-2 text-text-2" }[mod.accent];
  return (
    <Page>
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <span className={`grid size-14 place-items-center rounded-2xl ${tone}`}>
          <Icon name={mod.icon} className="size-7" />
        </span>
        <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.025em]">{t("shell.comingSoonTitle", { name })}</h1>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-text-2">{t("shell.comingSoonBody", { name })}</p>
      </div>
    </Page>
  );
}

function App() {
  const { path } = useLocation();
  React.useEffect(() => {
    const id = setTimeout(() => toast("You're viewing a demo", { description: "Sample data for an Indian salaried user. Try adding, editing or importing; changes reset when you reload.", duration: 9000 }), 600);
    return () => clearTimeout(id);
  }, []);
  const View = ROUTES[path];
  const habitId = path.match(/^\/habits\/([^/]+)$/)?.[1];
  const content = View ? <View /> : habitId ? <HabitDetailView id={habitId} /> : path.startsWith("/m/") ? <ComingSoon moduleKey={path.slice(3)} /> : <TodayView />;
  return <AppShell me={me}>{content}</AppShell>;
}

createRoot(document.getElementById("root")!).render(
  <IntlProvider locale="en" messages={messages} timeZone="Asia/Kolkata">
    <Providers>
      <App />
    </Providers>
  </IntlProvider>,
);

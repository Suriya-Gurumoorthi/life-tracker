/**
 * The module contract. Every life area (finance, habits, medicines, health…)
 * is a module that declares what it contributes to the shared shell. The shell
 * (navigation, search, assistant, reminders, timeline) reads manifests and
 * never hard-codes a module.
 */

export type ModuleKey = "finance" | "habits" | "medicines" | "health" | "journal";

export type ModuleStatus = "active" | "coming_soon";

export interface ModuleNavItem {
  /** Route path inside the web app, e.g. "/finance/transactions". */
  href: string;
  /** i18n key for the label, e.g. "nav.finance.transactions". */
  labelKey: string;
  /** Icon name from the shared icon set (lucide). */
  icon: string;
}

export interface LifeModuleManifest {
  key: ModuleKey;
  version: string;
  status: ModuleStatus;
  /** i18n key of the module name. */
  nameKey: string;
  icon: string;
  /** Accent colour token name; each module has its own (see web design tokens). */
  accent: "money" | "habit" | "meds" | "health" | "journal";
  navigation: ModuleNavItem[];
  /** Life-event kinds this module writes to the shared timeline. */
  eventKinds: readonly string[];
  /** Names of assistant tools the module registers (see packages/ai tools). */
  assistantTools: readonly string[];
  /** Reminder types the module can schedule through the shared engine. */
  reminderTypes: readonly string[];
}

export const FINANCE_EVENT_KINDS = [
  "finance.transaction.created",
  "finance.transaction.updated",
  "finance.transaction.deleted",
  "finance.import.completed",
  "finance.account.created",
  "finance.account.updated",
  "finance.goal.contribution",
  "finance.rule.learned",
] as const;

export type FinanceEventKind = (typeof FINANCE_EVENT_KINDS)[number];

export const HABIT_EVENT_KINDS = ["habits.habit.created", "habits.habit.updated", "habits.checkin", "habits.skip", "habits.checkin.cleared"] as const;

export type HabitEventKind = (typeof HABIT_EVENT_KINDS)[number];

export const MODULES: LifeModuleManifest[] = [
  {
    key: "finance",
    version: "0.1.0",
    status: "active",
    nameKey: "modules.finance",
    icon: "wallet",
    accent: "money",
    navigation: [
      { href: "/finance", labelKey: "nav.finance.overview", icon: "layout-dashboard" },
      { href: "/finance/transactions", labelKey: "nav.finance.transactions", icon: "arrow-left-right" },
      { href: "/finance/accounts", labelKey: "nav.finance.accounts", icon: "landmark" },
      { href: "/finance/budgets", labelKey: "nav.finance.budgets", icon: "gauge" },
      { href: "/finance/goals", labelKey: "nav.finance.goals", icon: "target" },
      { href: "/finance/subscriptions", labelKey: "nav.finance.subscriptions", icon: "repeat" },
      { href: "/finance/import", labelKey: "nav.finance.import", icon: "upload" },
    ],
    eventKinds: FINANCE_EVENT_KINDS,
    assistantTools: ["finance_summary", "finance_query_transactions", "finance_spending_by_category", "finance_subscriptions", "finance_safe_to_spend", "finance_goals"],
    reminderTypes: ["finance.bill_due", "finance.subscription_renewal", "finance.card_due"],
  },
  {
    key: "habits",
    version: "0.1.0",
    status: "active",
    nameKey: "modules.habits",
    icon: "flame",
    accent: "habit",
    navigation: [{ href: "/habits", labelKey: "nav.habits.today", icon: "flame" }],
    eventKinds: HABIT_EVENT_KINDS,
    assistantTools: ["habits_today", "habits_stats"],
    reminderTypes: ["habits.checkin_due"],
  },
  { key: "medicines", version: "0.0.0", status: "coming_soon", nameKey: "modules.medicines", icon: "pill", accent: "meds", navigation: [], eventKinds: [], assistantTools: [], reminderTypes: [] },
  { key: "health", version: "0.0.0", status: "coming_soon", nameKey: "modules.health", icon: "heart-pulse", accent: "health", navigation: [], eventKinds: [], assistantTools: [], reminderTypes: [] },
];

export function activeModules(): LifeModuleManifest[] {
  return MODULES.filter((m) => m.status === "active");
}

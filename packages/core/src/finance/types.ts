/** Response shapes returned by the API and consumed by the web app. */
import type { ISODate } from "../dates";
import type { AccountKind } from "./schemas";
import type { CategoryKind } from "./categories";
import type { Cadence } from "./recurring";

export interface AccountDTO {
  id: string;
  name: string;
  kind: AccountKind;
  institution: string | null;
  currency: string;
  /** Signed balance: negative for money owed on cards and loans. */
  balanceMinor: number;
  aliases: string[];
  creditLimitMinor: number | null;
  dueDay: number | null;
  statementDay: number | null;
  last4: string | null;
  archived: boolean;
  transactionCount: number;
}

export interface CategoryDTO {
  id: string;
  slug: string | null;
  name: string;
  group: string;
  kind: CategoryKind;
  icon: string;
  excludeFromSpending: boolean;
  hidden: boolean;
}

export interface TransactionDTO {
  id: string;
  accountId: string;
  date: ISODate;
  amountMinor: number;
  currency: string;
  description: string;
  merchant: string | null;
  categoryId: string | null;
  categorySource: "user" | "rule" | "learned" | "keyword" | "ai" | null;
  notes: string | null;
  tags: string[];
  transferGroupId: string | null;
  source: "manual" | "quick_add" | "import" | "demo";
  createdAt: string;
}

export interface TransactionPage {
  items: TransactionDTO[];
  nextCursor: string | null;
  totals: { inMinor: number; outMinor: number; count: number };
}

export interface CategorySpend {
  categoryId: string | null;
  name: string;
  group: string;
  icon: string;
  spentMinor: number;
  previousMinor: number;
  budgetMinor: number | null;
}

export interface DailyPoint {
  date: ISODate;
  /** Cumulative spend in this cycle up to and including this date. */
  cumulativeMinor: number;
  spentMinor: number;
}

export interface UpcomingItem {
  id: string;
  label: string;
  amountMinor: number;
  dueDate: ISODate;
  kind: "bill" | "subscription" | "card" | "emi" | "income";
}

export interface OverviewDTO {
  today: ISODate;
  cycle: { start: ISODate; end: ISODate; days: number; dayIndex: number };
  safeToSpend: {
    safeTodayMinor: number;
    dailyAllowanceMinor: number;
    availableMinor: number;
    daysLeft: number;
    spentTodayMinor: number;
    status: "healthy" | "tight" | "over";
    breakdown: { liquid: number; bills: number; cards: number; goals: number; buffer: number };
  };
  netWorthMinor: number;
  assetsMinor: number;
  liabilitiesMinor: number;
  cycleIncomeMinor: number;
  cycleSpendMinor: number;
  previousCycleSpendToDateMinor: number;
  pace: { current: DailyPoint[]; previous: DailyPoint[] };
  categories: CategorySpend[];
  upcoming: UpcomingItem[];
  recent: TransactionDTO[];
  heatmap: Array<{ date: ISODate; spentMinor: number }>;
  needsReviewCount: number;
}

export interface BudgetLineDTO {
  id: string;
  categoryId: string | null;
  name: string;
  icon: string;
  amountMinor: number;
  spentMinor: number;
  /** Expected spend by today if spent evenly over the cycle. */
  expectedToDateMinor: number;
}

export interface GoalDTO {
  id: string;
  name: string;
  icon: string;
  targetMinor: number;
  savedMinor: number;
  targetDate: ISODate | null;
  monthlyContributionMinor: number;
  projectedDate: ISODate | null;
  requiredMonthlyMinor: number | null;
  archived: boolean;
}

export interface RecurringDTO {
  id: string;
  merchant: string;
  cadence: Cadence;
  amountMinor: number;
  variable: boolean;
  lastDate: ISODate;
  nextDue: ISODate;
  occurrences: number;
  status: "suggested" | "active" | "ignored" | "cancelled";
  categoryId: string | null;
  accountId: string | null;
  monthlyMinor: number;
  yearlyMinor: number;
  priceChangeMinor: number | null;
}

export interface ImportPreviewDTO {
  uploadId: string;
  fileName: string;
  headers: string[];
  sampleRows: string[][];
  mapping: import("./import").ColumnMapping | null;
  parsedCount: number;
  duplicateCount: number;
  preview: Array<{ date: ISODate; description: string; amountMinor: number; duplicate: boolean; merchant: string; categoryName: string | null }>;
}

export interface ChatMessageDTO {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Structured blocks the UI renders (tables, mini charts, transaction lists). */
  blocks?: Array<
    | { type: "table"; columns: string[]; rows: Array<Array<string | number>> }
    | { type: "transactions"; ids: string[] }
    | { type: "stat"; label: string; valueMinor: number }
  >;
  createdAt: string;
}

export interface MeDTO {
  id: string;
  name: string;
  email: string;
  image: string | null;
  settings: { paydayOfMonth: number; bufferMinor: number; timeZone: string; locale: string; currency: string; onboarded: boolean; profile: Record<string, unknown> };
  ai: { provider: string; configured: boolean };
}

/**
 * Request schemas shared by the API (validation) and the web app (forms).
 * One definition, so client and server never disagree.
 */
import { z } from "zod";

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const ACCOUNT_KINDS = ["bank", "credit_card", "cash", "wallet", "loan", "investment", "asset"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

/** Kinds that count as spendable money today. */
export const LIQUID_KINDS: readonly AccountKind[] = ["bank", "cash", "wallet"];
/** Kinds whose balance is money owed (shown as negative). */
export const LIABILITY_KINDS: readonly AccountKind[] = ["credit_card", "loan"];

export const accountCreate = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(ACCOUNT_KINDS),
  institution: z.string().trim().max(60).optional().nullable(),
  currency: z.string().length(3).default("INR"),
  /** Opening balance in minor units; for cards and loans, the amount owed as a positive number. */
  openingBalanceMinor: z.number().int().default(0),
  openingDate: isoDate.optional(),
  aliases: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  creditLimitMinor: z.number().int().positive().optional().nullable(),
  statementDay: z.number().int().min(1).max(31).optional().nullable(),
  dueDay: z.number().int().min(1).max(31).optional().nullable(),
  last4: z.string().regex(/^\d{4}$/).optional().nullable(),
});
export type AccountCreate = z.infer<typeof accountCreate>;
export const accountUpdate = accountCreate.partial().extend({ archived: z.boolean().optional() });

export const TXN_KINDS = ["expense", "income", "transfer"] as const;

export const transactionCreate = z.object({
  accountId: z.string().uuid(),
  date: isoDate,
  /** Signed for the account: negative = money out. */
  amountMinor: z.number().int().refine((v) => v !== 0, "Amount cannot be zero"),
  description: z.string().trim().min(1).max(200),
  merchant: z.string().trim().max(80).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  tags: z.array(z.string().max(30)).max(10).default([]),
  /** For transfers: the other account. Creates a linked pair. */
  transferAccountId: z.string().uuid().optional().nullable(),
});
export type TransactionCreate = z.infer<typeof transactionCreate>;

export const transactionUpdate = transactionCreate.omit({ transferAccountId: true }).partial().extend({
  /** Remember this merchant→category choice for future transactions. Default true. */
  learn: z.boolean().optional(),
});

export const bulkCategorise = z.object({
  ids: z.array(z.string().uuid()).min(1).max(1000),
  categoryId: z.string().uuid(),
  learn: z.boolean().default(true),
});

export const quickAddRequest = z.object({
  text: z.string().trim().min(1).max(300),
  /** Preview only: return the parse without saving. */
  preview: z.boolean().default(false),
});

export const transactionQuery = z.object({
  q: z.string().optional(),
  accountId: z.string().uuid().optional(),
  categoryId: z.string().optional(), // uuid or "none"
  from: isoDate.optional(),
  to: isoDate.optional(),
  direction: z.enum(["in", "out"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  cursor: z.string().optional(),
});

export const budgetUpsert = z.object({
  /** null = overall spending budget for the cycle. */
  categoryId: z.string().uuid().nullable(),
  amountMinor: z.number().int().positive(),
});

export const goalCreate = z.object({
  name: z.string().trim().min(1).max(60),
  targetMinor: z.number().int().positive(),
  targetDate: isoDate.optional().nullable(),
  icon: z.string().max(30).default("target"),
  monthlyContributionMinor: z.number().int().nonnegative().default(0),
  linkedAccountId: z.string().uuid().optional().nullable(),
});
export const goalUpdate = goalCreate.partial().extend({ archived: z.boolean().optional() });
export const goalContribution = z.object({ amountMinor: z.number().int(), date: isoDate, note: z.string().max(200).optional() });

export const settingsUpdate = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  paydayOfMonth: z.number().int().min(1).max(31).optional(),
  bufferMinor: z.number().int().nonnegative().optional(),
  timeZone: z.string().max(60).optional(),
  locale: z.string().max(10).optional(),
  currency: z.string().length(3).optional(),
});

export const INCOME_TYPES = ["salaried", "freelance", "business", "student", "other"] as const;
export const FOCUS_AREAS = ["safe_to_spend", "stop_overspending", "save_goal", "bills", "debt", "net_worth"] as const;
export const LOG_STYLES = ["quick", "import", "both"] as const;

export const onboardingComplete = z.object({
  paydayOfMonth: z.number().int().min(1).max(31),
  incomeType: z.enum(INCOME_TYPES).optional(),
  monthlyIncomeMinor: z.number().int().nonnegative().optional(),
  /** Rent, EMIs and other fixed monthly costs. */
  fixedCostsMinor: z.number().int().nonnegative().optional(),
  bufferMinor: z.number().int().nonnegative().default(0),
  focus: z.array(z.enum(FOCUS_AREAS)).max(6).default([]),
  goal: goalCreate.optional(),
  logStyle: z.enum(LOG_STYLES).optional(),
  accounts: z.array(accountCreate).max(20).default([]),
  loadDemoData: z.boolean().default(false),
});
export type OnboardingComplete = z.infer<typeof onboardingComplete>;

export const importCommit = z.object({
  uploadId: z.string(),
  accountId: z.string().uuid(),
  mapping: z.object({
    date: z.number().int(),
    description: z.number().int(),
    amount: z.number().int().optional(),
    debit: z.number().int().optional(),
    credit: z.number().int().optional(),
    drCr: z.number().int().optional(),
    balance: z.number().int().optional(),
    reference: z.number().int().optional(),
    dateFormat: z.enum(["DMY", "MDY", "YMD"]),
    headerRow: z.number().int(),
  }),
});

export const recurringConfirm = z.object({
  status: z.enum(["active", "ignored", "cancelled"]),
  remindDaysBefore: z.number().int().min(0).max(14).optional(),
});

export const chatRequest = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1).max(2000),
});

export const ruleCreate = z.object({
  match: z.string().trim().min(2).max(80),
  categoryId: z.string().uuid(),
});

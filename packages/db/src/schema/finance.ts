/**
 * Finance module tables. Amounts are integer minor units (paise). A
 * transaction's amount is signed for its account: negative = money out.
 * A transfer is two linked rows sharing transfer_group_id.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, date, index, integer, jsonb, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const finAccount = pgTable(
  "fin_account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind").$type<"bank" | "credit_card" | "cash" | "wallet" | "loan" | "investment" | "asset">().notNull(),
    institution: text("institution"),
    currency: text("currency").notNull().default("INR"),
    /** Signed opening balance (cards/loans negative). */
    openingBalanceMinor: bigint("opening_balance_minor", { mode: "number" }).notNull().default(0),
    openingDate: date("opening_date", { mode: "string" }),
    aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
    creditLimitMinor: bigint("credit_limit_minor", { mode: "number" }),
    statementDay: smallint("statement_day"),
    dueDay: smallint("due_day"),
    last4: text("last4"),
    archived: boolean("archived").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fin_account_user").on(t.userId)],
);

export const finCategory = pgTable(
  "fin_category",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** Stable key for system categories (e.g. "food_delivery"); null for user-made ones. */
    slug: text("slug"),
    name: text("name").notNull(),
    group: text("group_name").notNull(),
    kind: text("kind").$type<"expense" | "income" | "transfer">().notNull(),
    icon: text("icon").notNull().default("circle"),
    excludeFromSpending: boolean("exclude_from_spending").notNull().default(false),
    hidden: boolean("hidden").notNull().default(false),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("fin_category_user").on(t.userId), uniqueIndex("fin_category_user_slug").on(t.userId, t.slug)],
);

export const finTransaction = pgTable(
  "fin_transaction",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").notNull().references(() => finAccount.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("INR"),
    description: text("description").notNull(),
    merchantKey: text("merchant_key"),
    merchantName: text("merchant_name"),
    categoryId: uuid("category_id").references(() => finCategory.id, { onDelete: "set null" }),
    categorySource: text("category_source").$type<"user" | "rule" | "learned" | "keyword" | "ai">(),
    notes: text("notes"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    transferGroupId: uuid("transfer_group_id"),
    source: text("source").$type<"manual" | "quick_add" | "import" | "demo">().notNull().default("manual"),
    fingerprint: text("fingerprint"),
    importBatchId: uuid("import_batch_id"),
    needsReview: boolean("needs_review").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [
    index("fin_txn_user_date").on(t.userId, t.date.desc(), t.createdAt.desc()),
    index("fin_txn_account").on(t.accountId, t.date),
    index("fin_txn_merchant").on(t.userId, t.merchantKey),
    index("fin_txn_transfer").on(t.transferGroupId),
    uniqueIndex("fin_txn_fingerprint").on(t.userId, t.fingerprint).where(sql`${t.fingerprint} is not null and ${t.deletedAt} is null`),
  ],
);

/**
 * Categorisation rules. "learned" rules come from the user's corrections;
 * "user" rules are written explicitly. Matching: merchant_key equality first,
 * then substring on the description.
 */
export const finRule = pgTable(
  "fin_rule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    matchType: text("match_type").$type<"merchant" | "contains">().notNull(),
    match: text("match").notNull(),
    categoryId: uuid("category_id").notNull().references(() => finCategory.id, { onDelete: "cascade" }),
    source: text("source").$type<"user" | "learned">().notNull(),
    hits: integer("hits").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("fin_rule_unique").on(t.userId, t.matchType, t.match)],
);

export const finBudget = pgTable(
  "fin_budget",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    /** null = overall spending limit for the pay cycle. */
    categoryId: uuid("category_id").references(() => finCategory.id, { onDelete: "cascade" }),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("fin_budget_unique").on(t.userId, sql`coalesce(${t.categoryId}, '00000000-0000-0000-0000-000000000000'::uuid)`)],
);

export const finGoal = pgTable("fin_goal", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("target"),
  targetMinor: bigint("target_minor", { mode: "number" }).notNull(),
  targetDate: date("target_date", { mode: "string" }),
  monthlyContributionMinor: bigint("monthly_contribution_minor", { mode: "number" }).notNull().default(0),
  linkedAccountId: uuid("linked_account_id").references(() => finAccount.id, { onDelete: "set null" }),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const finGoalContribution = pgTable("fin_goal_contribution", {
  id: uuid("id").primaryKey().defaultRandom(),
  goalId: uuid("goal_id").notNull().references(() => finGoal.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
  date: date("date", { mode: "string" }).notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const finRecurring = pgTable(
  "fin_recurring",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    merchantKey: text("merchant_key").notNull(),
    merchantName: text("merchant_name").notNull(),
    direction: text("direction").$type<"in" | "out">().notNull(),
    cadence: text("cadence").$type<"weekly" | "monthly" | "quarterly" | "yearly">().notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    previousAmountMinor: bigint("previous_amount_minor", { mode: "number" }),
    variable: boolean("variable").notNull().default(false),
    lastDate: date("last_date", { mode: "string" }).notNull(),
    nextDue: date("next_due", { mode: "string" }).notNull(),
    occurrences: integer("occurrences").notNull().default(0),
    confidence: integer("confidence_pct").notNull().default(0),
    status: text("status").$type<"suggested" | "active" | "ignored" | "cancelled">().notNull().default("suggested"),
    categoryId: uuid("category_id").references(() => finCategory.id, { onDelete: "set null" }),
    accountId: uuid("account_id").references(() => finAccount.id, { onDelete: "set null" }),
    remindDaysBefore: smallint("remind_days_before").notNull().default(2),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("fin_recurring_unique").on(t.userId, t.merchantKey, t.direction)],
);

/** Parsed upload waiting for the user to confirm the column mapping. */
export const finImportUpload = pgTable("fin_import_upload", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  fileName: text("file_name").notNull(),
  rows: jsonb("rows").$type<unknown[][]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const finImportBatch = pgTable("fin_import_batch", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accountId: uuid("account_id").notNull().references(() => finAccount.id, { onDelete: "cascade" }),
  fileName: text("file_name").notNull(),
  rowCount: integer("row_count").notNull(),
  importedCount: integer("imported_count").notNull(),
  duplicateCount: integer("duplicate_count").notNull(),
  mapping: jsonb("mapping").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

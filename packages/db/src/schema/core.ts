/**
 * The shared "life OS" core. Every module (finance today; habits, medicines
 * and health later) writes to these tables, so the timeline, reminders,
 * assistant and audit trail work across modules without changes.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, date, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";

export const userSettings = pgTable("user_settings", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  paydayOfMonth: smallint("payday_of_month").notNull().default(1),
  bufferMinor: bigint("buffer_minor", { mode: "number" }).notNull().default(0),
  timeZone: text("time_zone").notNull().default("Asia/Kolkata"),
  locale: text("locale").notNull().default("en-IN"),
  currency: text("currency").notNull().default("INR"),
  onboarded: boolean("onboarded").notNull().default(false),
  /** Answers from onboarding (income, focus areas, ...). Free-form so new questions need no migration. */
  profile: jsonb("profile").$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Which modules a user has switched on, plus per-module settings. */
export const moduleState = pgTable(
  "module_state",
  {
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    moduleKey: text("module_key").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [primaryKey({ columns: [t.userId, t.moduleKey] })],
);

/**
 * The universal timeline. Append-only: corrections are new events. Holds a
 * before/after snapshot for updates, which powers undo and the audit log.
 */
export const lifeEvent = pgTable(
  "life_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    module: text("module").notNull(),
    kind: text("kind").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    subjectId: uuid("subject_id"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    source: text("source").notNull().default("app"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("life_event_user_time").on(t.userId, t.occurredAt.desc()), index("life_event_user_kind").on(t.userId, t.module, t.kind)],
);

/** Shared reminder engine: bills now; doses and habits later. */
export const reminder = pgTable(
  "reminder",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    module: text("module").notNull(),
    type: text("type").notNull(),
    subjectId: uuid("subject_id"),
    title: text("title").notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    remindAt: timestamp("remind_at", { withTimezone: true }).notNull(),
    status: text("status").$type<"pending" | "sent" | "dismissed" | "done">().notNull().default("pending"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reminder_user_due").on(t.userId, t.status, t.remindAt)],
);

/** Every model call, for cost tracking and the user-visible AI audit log. */
export const aiCall = pgTable(
  "ai_call",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    task: text("task").notNull(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    servedModel: text("served_model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    latencyMs: integer("latency_ms"),
    status: text("status").$type<"ok" | "error">().notNull(),
    error: text("error"),
    /** Redacted summary of what the model was shown. Never raw account numbers. */
    preview: text("preview"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_call_user_time").on(t.userId, t.createdAt.desc())],
);

/** Changes the assistant proposes; applied only when the user approves. */
export const aiAction = pgTable("ai_action", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  module: text("module").notNull(),
  kind: text("kind").notNull(),
  summary: text("summary").notNull(),
  proposal: jsonb("proposal").$type<Record<string, unknown>>().notNull(),
  status: text("status").$type<"proposed" | "applied" | "rejected" | "undone">().notNull().default("proposed"),
  undo: jsonb("undo").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
});

export const conversation = pgTable("conversation", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("New conversation"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const chatMessage = pgTable(
  "chat_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id").notNull().references(() => conversation.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    role: text("role").$type<"user" | "assistant">().notNull(),
    content: text("content").notNull(),
    blocks: jsonb("blocks").$type<unknown[]>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
  },
  (t) => [index("chat_message_conv").on(t.conversationId, t.createdAt)],
);

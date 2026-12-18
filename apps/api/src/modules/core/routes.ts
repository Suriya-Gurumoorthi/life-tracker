import { Hono } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { MODULES } from "@life/core";
import { chatRequest, onboardingComplete, settingsUpdate, type MeDTO } from "@life/core/finance";
import { ai } from "../../lib/ai";
import { db, schema } from "../../lib/db";
import { body, parse } from "../../lib/http";
import { getSettings, userClock } from "../../lib/settings";
import { createAccount } from "../finance/accounts";
import { upsertBudget } from "../finance/budgets";
import { createGoal } from "../finance/goals";
import { loadDemoData } from "../finance/demo";
import { getOverview } from "../finance/overview";
import { habitNotifications, loadHabitDemo } from "../habits";
import { API_MODULES } from "../registry";
import type { AppEnv } from "../types";
import { chat, deleteConversation, getMessages, listConversations } from "./assistant";

export const coreRoutes = new Hono<AppEnv>()
  .get("/me", async (c) => {
    const u = c.get("user");
    const s = await getSettings(u.id);
    const me: MeDTO = {
      id: u.id,
      name: u.name,
      email: u.email,
      image: u.image ?? null,
      settings: { paydayOfMonth: s.paydayOfMonth, bufferMinor: s.bufferMinor, timeZone: s.timeZone, locale: s.locale, currency: s.currency, onboarded: s.onboarded, profile: s.profile },
      ai: { provider: ai.providerName, configured: ai.configured },
    };
    return c.json(me);
  })
  .get("/modules", (c) => c.json(MODULES))
  .patch("/settings", async (c) => {
    const u = c.get("user");
    const b = await body(c, settingsUpdate);
    await getSettings(u.id);
    await db
      .update(schema.userSettings)
      .set({
        ...(b.paydayOfMonth !== undefined && { paydayOfMonth: b.paydayOfMonth }),
        ...(b.bufferMinor !== undefined && { bufferMinor: b.bufferMinor }),
        ...(b.timeZone !== undefined && { timeZone: b.timeZone }),
        ...(b.locale !== undefined && { locale: b.locale }),
        ...(b.currency !== undefined && { currency: b.currency }),
        updatedAt: new Date(),
      })
      .where(eq(schema.userSettings.userId, u.id));
    if (b.name) await db.update(schema.user).set({ name: b.name, updatedAt: new Date() }).where(eq(schema.user.id, u.id));
    return c.json({ ok: true });
  })
  .post("/onboarding", async (c) => {
    const u = c.get("user");
    const b = await body(c, onboardingComplete);
    await getSettings(u.id);
    const profile = {
      incomeType: b.incomeType,
      monthlyIncomeMinor: b.monthlyIncomeMinor,
      fixedCostsMinor: b.fixedCostsMinor,
      focus: b.focus,
      logStyle: b.logStyle,
    };
    await db.update(schema.userSettings).set({ paydayOfMonth: b.paydayOfMonth, bufferMinor: b.bufferMinor, profile, onboarded: true, updatedAt: new Date() }).where(eq(schema.userSettings.userId, u.id));
    for (const a of b.accounts) await createAccount(u.id, a);
    if (b.loadDemoData) {
      await loadDemoData(u.id);
      await loadHabitDemo(u.id);
    } else {
      if (b.goal) await createGoal(u.id, b.goal);
      // A first spending plan: income minus what they want to save each month.
      if (b.monthlyIncomeMinor) {
        const plan = b.monthlyIncomeMinor - (b.goal?.monthlyContributionMinor ?? 0);
        if (plan > 0) await upsertBudget(u.id, null, plan);
      }
    }
    return c.json({ ok: true, next: !b.loadDemoData && b.logStyle === "import" ? "/finance/import" : "/today" });
  })

  // Today: the cross-module home. Finance is the only module for now.
  .get("/today", async (c) => {
    const userId = c.get("user").id;
    const { today } = await userClock(userId);
    const finance = await getOverview(userId);
    const timeline = await db.select().from(schema.lifeEvent).where(and(eq(schema.lifeEvent.userId, userId), sql`${schema.lifeEvent.occurredAt} > now() - interval '2 days'`)).orderBy(desc(schema.lifeEvent.occurredAt)).limit(20);
    return c.json({ today, finance, timeline: timeline.map((e) => ({ id: e.id, module: e.module, kind: e.kind, occurredAt: e.occurredAt.toISOString(), payload: e.payload })) });
  })
  .get("/timeline", async (c) => {
    const limit = parse(z.coerce.number().int().min(1).max(200).default(50), c.req.query("limit"));
    const rows = await db.select().from(schema.lifeEvent).where(eq(schema.lifeEvent.userId, c.get("user").id)).orderBy(desc(schema.lifeEvent.occurredAt)).limit(limit);
    return c.json(rows.map((e) => ({ id: e.id, module: e.module, kind: e.kind, occurredAt: e.occurredAt.toISOString(), subjectId: e.subjectId, payload: e.payload, source: e.source })));
  })
  .get("/notifications", async (c) => {
    const userId = c.get("user").id;
    const o = await getOverview(userId);
    // Text is composed by the web app (i18n); the API sends a kind and parameters.
    const items = [
      ...o.upcoming
        .filter((u) => u.kind !== "income" && u.dueDate <= addDaysISO(o.today, 3))
        .map((u) => ({ id: `due-${u.id}`, kind: "bill_due" as const, params: { label: u.label, dueDate: u.dueDate, isToday: u.dueDate === o.today }, amountMinor: u.amountMinor, href: "/finance/subscriptions" })),
      ...(o.needsReviewCount ? [{ id: "review", kind: "review" as const, params: { count: o.needsReviewCount }, amountMinor: null, href: "/finance/transactions?review=1" }] : []),
      ...(o.safeToSpend.status === "over" ? [{ id: "over", kind: "over_budget" as const, params: {}, amountMinor: o.safeToSpend.availableMinor, href: "/finance" }] : []),
      ...(await habitNotifications(userId)),
    ];
    return c.json(items);
  })

  // Assistant
  .get("/assistant/conversations", async (c) => c.json(await listConversations(c.get("user").id)))
  .get("/assistant/conversations/:id", async (c) => c.json(await getMessages(c.get("user").id, parse(z.string().uuid(), c.req.param("id")))))
  .delete("/assistant/conversations/:id", async (c) => {
    await deleteConversation(c.get("user").id, parse(z.string().uuid(), c.req.param("id")));
    return c.json({ ok: true });
  })
  .post("/assistant/chat", async (c) => {
    const b = await body(c, chatRequest);
    return c.json(await chat(c.get("user").id, b.message, b.conversationId));
  })

  // Privacy: what the AI saw, and a full export
  .get("/ai/calls", async (c) => {
    const rows = await db.select().from(schema.aiCall).where(eq(schema.aiCall.userId, c.get("user").id)).orderBy(desc(schema.aiCall.createdAt)).limit(100);
    return c.json(rows.map((r) => ({ id: r.id, task: r.task, provider: r.provider, model: r.model, servedModel: r.servedModel, status: r.status, latencyMs: r.latencyMs, inputTokens: r.inputTokens, outputTokens: r.outputTokens, preview: r.preview, createdAt: r.createdAt.toISOString() })));
  })
  .get("/export", async (c) => {
    const u = c.get("user");
    const modules: Record<string, unknown> = {};
    for (const m of API_MODULES) if (m.exportData) modules[m.manifest.key] = await m.exportData(u.id);
    const events = await db.select().from(schema.lifeEvent).where(eq(schema.lifeEvent.userId, u.id));
    c.header("Content-Disposition", `attachment; filename="life-tracker-export-${new Date().toISOString().slice(0, 10)}.json"`);
    return c.json({ exportedAt: new Date().toISOString(), user: { id: u.id, name: u.name, email: u.email }, settings: await getSettings(u.id), modules, timeline: events });
  })
  .get("/export/transactions.csv", async (c) => {
    const u = c.get("user");
    const T = schema.finTransaction;
    const rows = await db
      .select({ date: T.date, amount: T.amountMinor, description: T.description, merchant: T.merchantName, category: schema.finCategory.name, account: schema.finAccount.name, notes: T.notes })
      .from(T)
      .leftJoin(schema.finCategory, eq(schema.finCategory.id, T.categoryId))
      .innerJoin(schema.finAccount, eq(schema.finAccount.id, T.accountId))
      .where(and(eq(T.userId, u.id), sql`${T.deletedAt} is null`))
      .orderBy(desc(T.date));
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = ["date,amount,account,merchant,category,description,notes", ...rows.map((r) => [r.date, (r.amount / 100).toFixed(2), r.account, r.merchant, r.category, r.description, r.notes].map(esc).join(","))].join("\n");
    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", `attachment; filename="transactions-${new Date().toISOString().slice(0, 10)}.csv"`);
    return c.body(csv);
  });

function addDaysISO(d: string, n: number): string {
  const dt = new Date(`${d}T12:00:00`);
  dt.setDate(dt.getDate() + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

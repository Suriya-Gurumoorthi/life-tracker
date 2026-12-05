import { Hono } from "hono";
import { z } from "zod";
import {
  accountCreate,
  accountUpdate,
  budgetUpsert,
  bulkCategorise as bulkCategoriseSchema,
  goalContribution,
  goalCreate,
  goalUpdate,
  importCommit,
  quickAddRequest,
  recurringConfirm,
  ruleCreate,
  transactionCreate,
  transactionQuery,
  transactionUpdate,
} from "@life/core/finance";
import { and, eq } from "drizzle-orm";
import { db, schema } from "../../lib/db";
import { body, HttpError, parse, query } from "../../lib/http";
import type { AppEnv } from "../types";
import { createAccount, listAccounts, updateAccount } from "./accounts";
import { deleteBudget, listBudgets, upsertBudget } from "./budgets";
import { listCategories, toCategoryDTO } from "./categories";
import { learnMerchantCategory } from "./categoriser";
import { hasDemoData, loadDemoData, removeDemoData } from "./demo";
import { addContribution, createGoal, deleteGoal, listGoals, updateGoal } from "./goals";
import { commitImport, createUpload, previewImport } from "./import";
import { getOverview } from "./overview";
import { listRecurring, refreshRecurring, setRecurringStatus } from "./recurring";
import { bulkCategorise, createTransaction, deleteTransaction, getTransaction, listTransactions, quickAdd, restoreTransaction, toTxnDTO, updateTransaction } from "./transactions";

const uuid = z.string().uuid();

export const financeRoutes = new Hono<AppEnv>()
  .get("/overview", async (c) => c.json(await getOverview(c.get("user").id)))

  // Accounts
  .get("/accounts", async (c) => c.json(await listAccounts(c.get("user").id, { includeArchived: c.req.query("archived") === "1" })))
  .post("/accounts", async (c) => {
    const row = await createAccount(c.get("user").id, await body(c, accountCreate));
    return c.json({ id: row.id }, 201);
  })
  .patch("/accounts/:id", async (c) => {
    await updateAccount(c.get("user").id, parse(uuid, c.req.param("id")), await body(c, accountUpdate));
    return c.json({ ok: true });
  })

  // Categories and rules
  .get("/categories", async (c) => c.json((await listCategories(c.get("user").id)).map(toCategoryDTO)))
  .get("/rules", async (c) => {
    const rows = await db.select().from(schema.finRule).where(eq(schema.finRule.userId, c.get("user").id));
    return c.json(rows.map((r) => ({ id: r.id, matchType: r.matchType, match: r.match, categoryId: r.categoryId, source: r.source, hits: r.hits })));
  })
  .post("/rules", async (c) => {
    const userId = c.get("user").id;
    const r = await body(c, ruleCreate);
    await db.insert(schema.finRule).values({ userId, matchType: "contains", match: r.match.toLowerCase(), categoryId: r.categoryId, source: "user" }).onConflictDoUpdate({ target: [schema.finRule.userId, schema.finRule.matchType, schema.finRule.match], set: { categoryId: r.categoryId, source: "user" } });
    return c.json({ ok: true }, 201);
  })
  .delete("/rules/:id", async (c) => {
    await db.delete(schema.finRule).where(and(eq(schema.finRule.userId, c.get("user").id), eq(schema.finRule.id, parse(uuid, c.req.param("id")))));
    return c.json({ ok: true });
  })

  // Transactions
  .get("/transactions", async (c) => c.json(await listTransactions(c.get("user").id, query(c, transactionQuery))))
  .post("/transactions", async (c) => {
    const rows = await createTransaction(c.get("user").id, await body(c, transactionCreate));
    return c.json(rows.map(toTxnDTO), 201);
  })
  .get("/transactions/:id", async (c) => c.json(toTxnDTO(await getTransaction(c.get("user").id, parse(uuid, c.req.param("id"))))))
  .patch("/transactions/:id", async (c) => {
    const r = await updateTransaction(c.get("user").id, parse(uuid, c.req.param("id")), await body(c, transactionUpdate));
    return c.json({ transaction: toTxnDTO(r.transaction), alsoUpdated: r.alsoUpdated });
  })
  .delete("/transactions/:id", async (c) => {
    await deleteTransaction(c.get("user").id, parse(uuid, c.req.param("id")));
    return c.json({ ok: true });
  })
  .post("/transactions/:id/restore", async (c) => {
    await restoreTransaction(c.get("user").id, parse(uuid, c.req.param("id")));
    return c.json({ ok: true });
  })
  .post("/transactions/bulk-categorise", async (c) => {
    const b = await body(c, bulkCategoriseSchema);
    return c.json(await bulkCategorise(c.get("user").id, b.ids, b.categoryId, b.learn));
  })
  .post("/quick-add", async (c) => {
    const b = await body(c, quickAddRequest);
    return c.json(await quickAdd(c.get("user").id, b.text, b.preview), b.preview ? 200 : 201);
  })
  .post("/merchants/learn", async (c) => {
    const b = await body(c, z.object({ merchantKey: z.string().min(1), categoryId: uuid }));
    return c.json({ alsoUpdated: await learnMerchantCategory(c.get("user").id, b.merchantKey, b.categoryId) });
  })

  // Budgets
  .get("/budgets", async (c) => c.json(await listBudgets(c.get("user").id)))
  .put("/budgets", async (c) => {
    const b = await body(c, budgetUpsert);
    await upsertBudget(c.get("user").id, b.categoryId, b.amountMinor);
    return c.json({ ok: true });
  })
  .delete("/budgets/:id", async (c) => {
    await deleteBudget(c.get("user").id, parse(uuid, c.req.param("id")));
    return c.json({ ok: true });
  })

  // Goals
  .get("/goals", async (c) => c.json(await listGoals(c.get("user").id, c.req.query("archived") === "1")))
  .post("/goals", async (c) => c.json({ id: await createGoal(c.get("user").id, await body(c, goalCreate)) }, 201))
  .patch("/goals/:id", async (c) => {
    await updateGoal(c.get("user").id, parse(uuid, c.req.param("id")), await body(c, goalUpdate));
    return c.json({ ok: true });
  })
  .delete("/goals/:id", async (c) => {
    await deleteGoal(c.get("user").id, parse(uuid, c.req.param("id")));
    return c.json({ ok: true });
  })
  .post("/goals/:id/contributions", async (c) => {
    const b = await body(c, goalContribution);
    await addContribution(c.get("user").id, parse(uuid, c.req.param("id")), b.amountMinor, b.date, b.note);
    return c.json({ ok: true }, 201);
  })

  // Recurring payments and subscriptions
  .get("/recurring", async (c) => c.json(await listRecurring(c.get("user").id, { refresh: c.req.query("refresh") !== "0" })))
  .patch("/recurring/:id", async (c) => {
    const b = await body(c, recurringConfirm);
    return c.json(await setRecurringStatus(c.get("user").id, parse(uuid, c.req.param("id")), b.status, b.remindDaysBefore));
  })

  // Statement import
  .post("/import/upload", async (c) => {
    const form = await c.req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError(400, "no_file", "Attach a statement file.");
    const userId = c.get("user").id;
    const uploadId = await createUpload(userId, file.name, Buffer.from(await file.arrayBuffer()));
    const accountId = form.get("accountId");
    return c.json(await previewImport(userId, uploadId, typeof accountId === "string" && accountId ? parse(uuid, accountId) : null), 201);
  })
  .post("/import/preview", async (c) => {
    const b = await body(c, importCommit);
    return c.json(await previewImport(c.get("user").id, b.uploadId, b.accountId, b.mapping));
  })
  .post("/import/commit", async (c) => {
    const b = await body(c, importCommit);
    return c.json(await commitImport(c.get("user").id, b.uploadId, b.accountId, b.mapping));
  })

  // Sample data
  .get("/demo", async (c) => c.json({ loaded: await hasDemoData(c.get("user").id) }))
  .post("/demo", async (c) => {
    const userId = c.get("user").id;
    if (await hasDemoData(userId)) throw new HttpError(409, "already_loaded", "Sample data is already loaded.");
    return c.json(await loadDemoData(userId), 201);
  })
  .delete("/demo", async (c) => {
    await removeDemoData(c.get("user").id);
    return c.json({ ok: true });
  })
  .post("/recurring/refresh", async (c) => {
    await refreshRecurring(c.get("user").id);
    return c.json({ ok: true });
  });

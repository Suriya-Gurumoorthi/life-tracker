import { and, desc, eq, gte, ilike, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { AIError } from "@life/ai";
import { normaliseMerchant, parseQuickAdd, transactionQuery, type QuickAddParse, type TransactionCreate, type TransactionDTO, type TransactionPage } from "@life/core/finance";
import { fromMajor } from "@life/core";
import { ai } from "../../lib/ai";
import { db, schema, type Executor } from "../../lib/db";
import { recordEvent } from "../../lib/events";
import { HttpError, notFound } from "../../lib/http";
import { userClock } from "../../lib/settings";
import { defaultAccountId, getAccount, listAccounts } from "./accounts";
import { Categoriser, learnMerchantCategory } from "./categoriser";
import { listCategories } from "./categories";

export type TxnRow = typeof schema.finTransaction.$inferSelect;
const T = schema.finTransaction;

export function toTxnDTO(r: TxnRow): TransactionDTO {
  return {
    id: r.id,
    accountId: r.accountId,
    date: r.date,
    amountMinor: r.amountMinor,
    currency: r.currency,
    description: r.description,
    merchant: r.merchantName,
    categoryId: r.categoryId,
    categorySource: r.categorySource,
    notes: r.notes,
    tags: r.tags,
    transferGroupId: r.transferGroupId,
    source: r.source,
    createdAt: r.createdAt.toISOString(),
  };
}

const live = (userId: string) => and(eq(T.userId, userId), isNull(T.deletedAt));

export async function listTransactions(userId: string, q: z.infer<typeof transactionQuery>): Promise<TransactionPage> {
  const where: Array<SQL | undefined> = [live(userId)];
  if (q.accountId) where.push(eq(T.accountId, q.accountId));
  if (q.categoryId === "none") where.push(or(isNull(T.categoryId), eq(T.needsReview, true)));
  else if (q.categoryId) where.push(eq(T.categoryId, q.categoryId));
  if (q.from) where.push(gte(T.date, q.from));
  if (q.to) where.push(lte(T.date, q.to));
  if (q.direction === "in") where.push(sql`${T.amountMinor} > 0`);
  if (q.direction === "out") where.push(sql`${T.amountMinor} < 0`);
  if (q.q) {
    const like = `%${q.q.replace(/[%_]/g, "")}%`;
    const asNumber = Number(q.q.replace(/[₹,\s]/g, ""));
    where.push(
      or(
        ilike(T.description, like),
        ilike(T.merchantName, like),
        ilike(T.notes, like),
        Number.isFinite(asNumber) && asNumber > 0 ? sql`abs(${T.amountMinor}) = ${Math.round(asNumber * 100)}` : undefined,
      ),
    );
  }
  const cond = and(...where);
  const offset = q.cursor ? Number(q.cursor) || 0 : 0;
  const rows = await db.select().from(T).where(cond).orderBy(desc(T.date), desc(T.createdAt), desc(T.id)).limit(q.limit + 1).offset(offset);
  const [tot] = await db
    .select({
      inMinor: sql<string>`coalesce(sum(${T.amountMinor}) filter (where ${T.amountMinor} > 0), 0)`,
      outMinor: sql<string>`coalesce(-sum(${T.amountMinor}) filter (where ${T.amountMinor} < 0), 0)`,
      count: sql<number>`count(*)`.mapWith(Number),
    })
    .from(T)
    .where(cond);
  return {
    items: rows.slice(0, q.limit).map(toTxnDTO),
    nextCursor: rows.length > q.limit ? String(offset + q.limit) : null,
    totals: { inMinor: Number(tot?.inMinor ?? 0), outMinor: Number(tot?.outMinor ?? 0), count: tot?.count ?? 0 },
  };
}

export async function getTransaction(userId: string, id: string, exec: Executor = db): Promise<TxnRow> {
  const [row] = await exec.select().from(T).where(and(live(userId), eq(T.id, id)));
  if (!row) throw notFound("Transaction");
  return row;
}

export interface CreateOptions {
  source?: TxnRow["source"];
  categoriser?: Categoriser;
  exec?: Executor;
  log?: boolean;
}

/** Create one transaction, or a linked pair for a transfer between two of the user's accounts. */
export async function createTransaction(userId: string, input: TransactionCreate, opts: CreateOptions = {}): Promise<TxnRow[]> {
  const run = async (exec: Executor) => {
    const account = await getAccount(userId, input.accountId, exec);
    const merchant = input.merchant ? { name: input.merchant, key: normaliseMerchant(input.merchant).key } : normaliseMerchant(input.description);
    const categoriser = opts.categoriser ?? (await Categoriser.forUser(userId, exec));

    if (input.transferAccountId) {
      if (input.transferAccountId === input.accountId) throw new HttpError(400, "invalid_transfer", "Pick two different accounts");
      const other = await getAccount(userId, input.transferAccountId, exec);
      const groupId = crypto.randomUUID();
      const slug = other.kind === "credit_card" ? "card_payment" : other.kind === "investment" ? "investments" : other.kind === "cash" ? "cash_withdrawal" : "transfer";
      const categoryId = categoriser.bySlug(slug)?.id ?? null;
      const amount = Math.abs(input.amountMinor);
      const base = { userId, date: input.date, currency: account.currency, description: input.description, merchantKey: null, merchantName: null, categoryId, categorySource: "user" as const, notes: input.notes ?? null, tags: input.tags, transferGroupId: groupId, source: opts.source ?? "manual" };
      const rows = await exec
        .insert(T)
        .values([
          { ...base, accountId: account.id, amountMinor: -amount, description: input.description || `To ${other.name}` },
          { ...base, accountId: other.id, amountMinor: amount, description: input.description || `From ${account.name}` },
        ])
        .returning();
      if (opts.log !== false) await recordEvent(exec, { userId, module: "finance", kind: "finance.transaction.created", subjectId: rows[0]!.id, payload: { transfer: true, amountMinor: amount, from: account.id, to: other.id } });
      return rows;
    }

    let categoryId = input.categoryId ?? null;
    let categorySource: TxnRow["categorySource"] = categoryId ? "user" : null;
    if (!categoryId) {
      const c = categoriser.categorise({ description: input.description, merchantKey: merchant.key, merchantName: merchant.name, amountMinor: input.amountMinor });
      categoryId = c.categoryId;
      categorySource = c.source;
    }
    const [row] = await exec
      .insert(T)
      .values({
        userId,
        accountId: account.id,
        date: input.date,
        amountMinor: input.amountMinor,
        currency: account.currency,
        description: input.description,
        merchantKey: merchant.key || null,
        merchantName: merchant.name,
        categoryId: categoryId ?? categoriser.uncategorisedId,
        categorySource,
        needsReview: !categoryId,
        notes: input.notes ?? null,
        tags: input.tags,
        source: opts.source ?? "manual",
      })
      .returning();
    if (opts.log !== false) await recordEvent(exec, { userId, module: "finance", kind: "finance.transaction.created", subjectId: row!.id, payload: { amountMinor: row!.amountMinor, merchant: row!.merchantName, source: row!.source } });
    return [row!];
  };
  return opts.exec ? run(opts.exec) : db.transaction(run);
}

export async function updateTransaction(
  userId: string,
  id: string,
  patch: Partial<TransactionCreate> & { learn?: boolean },
): Promise<{ transaction: TxnRow; alsoUpdated: number }> {
  return db.transaction(async (tx) => {
    const before = await getTransaction(userId, id, tx);
    if (patch.accountId) await getAccount(userId, patch.accountId, tx);
    const merchant = patch.merchant !== undefined && patch.merchant !== null ? normaliseMerchant(patch.merchant) : null;
    const [after] = await tx
      .update(T)
      .set({
        ...(patch.accountId !== undefined && { accountId: patch.accountId }),
        ...(patch.date !== undefined && { date: patch.date }),
        ...(patch.amountMinor !== undefined && { amountMinor: patch.amountMinor }),
        ...(patch.description !== undefined && { description: patch.description }),
        ...(merchant && { merchantName: patch.merchant!, merchantKey: merchant.key }),
        ...(patch.categoryId !== undefined && { categoryId: patch.categoryId, categorySource: "user" as const, needsReview: false }),
        ...(patch.notes !== undefined && { notes: patch.notes }),
        ...(patch.tags !== undefined && { tags: patch.tags }),
        updatedAt: new Date(),
      })
      .where(and(eq(T.userId, userId), eq(T.id, id)))
      .returning();
    // Keep both legs of a transfer in step.
    if (before.transferGroupId && (patch.date !== undefined || patch.amountMinor !== undefined || patch.description !== undefined)) {
      await tx
        .update(T)
        .set({
          ...(patch.date !== undefined && { date: patch.date }),
          ...(patch.amountMinor !== undefined && { amountMinor: -patch.amountMinor }),
          ...(patch.description !== undefined && { description: patch.description }),
          updatedAt: new Date(),
        })
        .where(and(eq(T.transferGroupId, before.transferGroupId), sql`${T.id} <> ${id}`));
    }
    let alsoUpdated = 0;
    if (patch.categoryId && patch.learn !== false && after!.merchantKey && !after!.transferGroupId && patch.categoryId !== before.categoryId) {
      alsoUpdated = await learnMerchantCategory(userId, after!.merchantKey, patch.categoryId, tx);
      await recordEvent(tx, { userId, module: "finance", kind: "finance.rule.learned", subjectId: id, payload: { merchantKey: after!.merchantKey, categoryId: patch.categoryId, alsoUpdated } });
    }
    await recordEvent(tx, { userId, module: "finance", kind: "finance.transaction.updated", subjectId: id, payload: { before: toTxnDTO(before), after: toTxnDTO(after!) } });
    return { transaction: after!, alsoUpdated };
  });
}

export async function deleteTransaction(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const row = await getTransaction(userId, id, tx);
    const cond = row.transferGroupId ? and(eq(T.userId, userId), eq(T.transferGroupId, row.transferGroupId)) : and(eq(T.userId, userId), eq(T.id, id));
    await tx.update(T).set({ deletedAt: new Date() }).where(cond);
    await recordEvent(tx, { userId, module: "finance", kind: "finance.transaction.deleted", subjectId: id, payload: { before: toTxnDTO(row) } });
  });
}

/** Undo a delete (the row is soft-deleted, so nothing is lost). */
export async function restoreTransaction(userId: string, id: string): Promise<void> {
  const [row] = await db.select().from(T).where(and(eq(T.userId, userId), eq(T.id, id)));
  if (!row) throw notFound("Transaction");
  const cond = row.transferGroupId ? and(eq(T.userId, userId), eq(T.transferGroupId, row.transferGroupId)) : and(eq(T.userId, userId), eq(T.id, id));
  await db.update(T).set({ deletedAt: null }).where(cond);
}

export async function bulkCategorise(userId: string, ids: string[], categoryId: string, learn: boolean): Promise<{ updated: number; alsoUpdated: number }> {
  return db.transaction(async (tx) => {
    const rows = await tx.update(T).set({ categoryId, categorySource: "user", needsReview: false, updatedAt: new Date() }).where(and(eq(T.userId, userId), inArray(T.id, ids))).returning();
    let alsoUpdated = 0;
    if (learn) {
      const keys = [...new Set(rows.map((r) => r.merchantKey).filter((k): k is string => Boolean(k)))];
      for (const k of keys) alsoUpdated += await learnMerchantCategory(userId, k, categoryId, tx);
    }
    return { updated: rows.length, alsoUpdated };
  });
}

// ---------- Quick add ----------

export interface QuickAddResult {
  parse: QuickAddParse & { accountName: string | null; categoryId: string | null; categoryName: string | null };
  transaction: TransactionDTO | null;
}

const aiParseSchema = z.object({
  amount: z.number().nullable(),
  direction: z.enum(["expense", "income"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string(),
  merchant: z.string().nullable(),
  category: z.string().nullable(),
  account: z.string().nullable(),
});

/**
 * One-line entry. The rules parser always runs (instant, offline). When an AI
 * provider is configured, the model refines the parse; if it fails or is not
 * configured we keep the rules result.
 */
export async function quickAdd(userId: string, text: string, preview: boolean): Promise<QuickAddResult> {
  const { today } = await userClock(userId);
  const accounts = await listAccounts(userId);
  const categories = await listCategories(userId);
  let parse = parseQuickAdd(text, today, accounts.map((a) => ({ id: a.id, name: a.name, kind: a.kind, aliases: a.aliases })));

  // Live preview stays on the instant rules parser; the AI refines only on save.
  if (ai.configured && !preview) {
    try {
      const r = await ai.json(
        "finance.quick_add",
        [
          {
            role: "system",
            content:
              `Parse a personal finance entry written by a user in India. Today is ${today}. Amounts are in rupees; "k" = thousand, "L" = lakh. ` +
              `Return {"amount":number|null,"direction":"expense"|"income","date":"YYYY-MM-DD","description":string,"merchant":string|null,"category":key|null,"account":name|null}. ` +
              `Accounts: ${accounts.map((a) => `${a.name} (${a.kind}${a.aliases.length ? `, also called ${a.aliases.join("/")}` : ""})`).join("; ") || "none"}. ` +
              `Category keys: ${categories.filter((c) => c.slug).map((c) => c.slug).join(", ")}.`,
          },
          { role: "user", content: text },
        ],
        aiParseSchema,
        { userId },
      );
      const account = r.account ? accounts.find((a) => a.name.toLowerCase() === r.account!.toLowerCase()) : undefined;
      parse = {
        amountMinor: r.amount !== null ? fromMajor(Math.abs(r.amount)) : parse.amountMinor,
        direction: r.direction,
        date: r.date <= today ? r.date : parse.date,
        description: r.description || parse.description,
        merchant: r.merchant || parse.merchant,
        categorySlug: r.category && categories.some((c) => c.slug === r.category) ? r.category : parse.categorySlug,
        accountId: account?.id ?? parse.accountId,
        confidence: Math.max(parse.confidence, 0.85),
        source: "ai",
      };
    } catch (err) {
      if (!(err instanceof AIError)) throw err;
    }
  }

  const accountId = parse.accountId ?? (await defaultAccountId(userId));
  let category = parse.categorySlug ? categories.find((c) => c.slug === parse.categorySlug) : undefined;
  if (parse.source === "rules") {
    const m = normaliseMerchant(parse.merchant || parse.description);
    const c = (await Categoriser.forUser(userId)).categorise({ description: parse.description, merchantKey: m.key, merchantName: m.name, amountMinor: parse.direction === "expense" ? -1 : 1 });
    if (c.categoryId) category = categories.find((x) => x.id === c.categoryId);
  }
  const resolved = {
    ...parse,
    accountId,
    accountName: accounts.find((a) => a.id === accountId)?.name ?? null,
    categoryId: category?.id ?? null,
    categoryName: category?.name ?? null,
  };
  if (preview) return { parse: resolved, transaction: null };
  if (!parse.amountMinor) throw new HttpError(422, "no_amount", "Add an amount, for example “chai 40”.");
  if (!accountId) throw new HttpError(422, "no_account", "Add an account first.");
  const [row] = await createTransaction(
    userId,
    {
      accountId,
      date: parse.date,
      amountMinor: parse.direction === "expense" ? -Math.abs(parse.amountMinor) : Math.abs(parse.amountMinor),
      description: parse.description,
      merchant: parse.merchant,
      // Rules parse: let the categoriser decide, so the user's learned rules beat keywords.
      categoryId: parse.source === "ai" ? (category?.id ?? null) : null,
      tags: [],
    },
    { source: "quick_add" },
  );
  return { parse: resolved, transaction: toTxnDTO(row!) };
}

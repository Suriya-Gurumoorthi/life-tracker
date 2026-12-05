/**
 * The one definition of "spending" used everywhere (overview, budgets,
 * assistant): money out, not a transfer, not in a category excluded from
 * spending (investments, card payments, cash withdrawals).
 */
import { and, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import { db, schema } from "../../lib/db";

const T = schema.finTransaction;
const C = schema.finCategory;

export function spendingWhere(userId: string, from: string, toExclusive: string): SQL {
  return and(
    eq(T.userId, userId),
    isNull(T.deletedAt),
    isNull(T.transferGroupId),
    sql`${T.amountMinor} < 0`,
    gte(T.date, from),
    lt(T.date, toExclusive),
    sql`(${C.id} is null or ${C.excludeFromSpending} = false)`,
  )!;
}

export function incomeWhere(userId: string, from: string, toExclusive: string): SQL {
  return and(
    eq(T.userId, userId),
    isNull(T.deletedAt),
    isNull(T.transferGroupId),
    sql`${T.amountMinor} > 0`,
    gte(T.date, from),
    lt(T.date, toExclusive),
    sql`(${C.id} is null or ${C.excludeFromSpending} = false)`,
  )!;
}

export async function totalSpend(userId: string, from: string, toExclusive: string): Promise<number> {
  const [r] = await db
    .select({ v: sql<string>`coalesce(-sum(${T.amountMinor}), 0)` })
    .from(T)
    .leftJoin(C, eq(C.id, T.categoryId))
    .where(spendingWhere(userId, from, toExclusive));
  return Number(r?.v ?? 0);
}

export async function totalIncome(userId: string, from: string, toExclusive: string): Promise<number> {
  const [r] = await db
    .select({ v: sql<string>`coalesce(sum(${T.amountMinor}), 0)` })
    .from(T)
    .leftJoin(C, eq(C.id, T.categoryId))
    .where(incomeWhere(userId, from, toExclusive));
  return Number(r?.v ?? 0);
}

export async function spendByCategory(userId: string, from: string, toExclusive: string): Promise<Map<string | null, number>> {
  const rows = await db
    .select({ id: T.categoryId, v: sql<string>`-sum(${T.amountMinor})` })
    .from(T)
    .leftJoin(C, eq(C.id, T.categoryId))
    .where(spendingWhere(userId, from, toExclusive))
    .groupBy(T.categoryId);
  return new Map(rows.map((r) => [r.id, Number(r.v)]));
}

export async function spendByDay(userId: string, from: string, toExclusive: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ d: T.date, v: sql<string>`-sum(${T.amountMinor})` })
    .from(T)
    .leftJoin(C, eq(C.id, T.categoryId))
    .where(spendingWhere(userId, from, toExclusive))
    .groupBy(T.date);
  return new Map(rows.map((r) => [r.d, Number(r.v)]));
}

import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { addDays } from "@life/core";
import { detectRecurring, monthlyEquivalent, type RecurringDTO } from "@life/core/finance";
import { db, schema } from "../../lib/db";
import { notFound } from "../../lib/http";
import { userClock } from "../../lib/settings";

const R = schema.finRecurring;
const T = schema.finTransaction;

/**
 * Re-run detection over the last 400 days and upsert series. User decisions
 * (active / ignored / cancelled) are kept; amounts and dates are refreshed, and
 * a price change is remembered so the UI can flag it.
 */
export async function refreshRecurring(userId: string): Promise<void> {
  const { today } = await userClock(userId);
  const rows = await db
    .select({ merchantKey: T.merchantKey, merchantName: T.merchantName, date: T.date, amountMinor: T.amountMinor, categoryId: T.categoryId, accountId: T.accountId })
    .from(T)
    .where(and(eq(T.userId, userId), isNull(T.deletedAt), isNull(T.transferGroupId), sql`${T.merchantKey} is not null`, sql`${T.date} >= ${addDays(today, -400)}`));
  const found = detectRecurring(
    rows.map((r) => ({ merchantKey: r.merchantKey!, merchantName: r.merchantName ?? r.merchantKey!, date: r.date, amountMinor: r.amountMinor, categoryId: r.categoryId, accountId: r.accountId })),
    today,
  );
  const existing = await db.select().from(R).where(eq(R.userId, userId));
  const byKey = new Map(existing.map((e) => [`${e.merchantKey}|${e.direction}`, e]));
  for (const f of found) {
    const direction = f.amountMinor < 0 ? "out" : "in";
    const prev = byKey.get(`${f.merchantKey}|${direction}`);
    const priceChanged = prev && !f.variable && prev.amountMinor !== f.amountMinor;
    await db
      .insert(R)
      .values({
        userId,
        merchantKey: f.merchantKey,
        merchantName: f.merchantName,
        direction,
        cadence: f.cadence,
        amountMinor: f.amountMinor,
        variable: f.variable,
        lastDate: f.lastDate,
        nextDue: f.nextDue,
        occurrences: f.occurrences,
        confidence: Math.round(f.confidence * 100),
        categoryId: f.categoryId,
        accountId: f.accountId,
        // High-confidence fixed series are trusted straight away.
        status: f.confidence >= 0.85 && !f.variable ? "active" : "suggested",
      })
      .onConflictDoUpdate({
        target: [R.userId, R.merchantKey, R.direction],
        set: {
          merchantName: f.merchantName,
          cadence: f.cadence,
          amountMinor: f.amountMinor,
          previousAmountMinor: priceChanged ? prev!.amountMinor : sql`${R.previousAmountMinor}`,
          variable: f.variable,
          lastDate: f.lastDate,
          nextDue: f.nextDue,
          occurrences: f.occurrences,
          confidence: Math.round(f.confidence * 100),
          categoryId: f.categoryId,
          accountId: f.accountId,
          updatedAt: new Date(),
        },
      });
  }
}

export function toRecurringDTO(r: typeof R.$inferSelect): RecurringDTO {
  const monthly = monthlyEquivalent(r.amountMinor, r.cadence);
  return {
    id: r.id,
    merchant: r.merchantName,
    cadence: r.cadence,
    amountMinor: r.amountMinor,
    variable: r.variable,
    lastDate: r.lastDate,
    nextDue: r.nextDue,
    occurrences: r.occurrences,
    status: r.status,
    categoryId: r.categoryId,
    accountId: r.accountId,
    monthlyMinor: monthly,
    yearlyMinor: monthly * 12,
    priceChangeMinor: r.previousAmountMinor !== null ? r.amountMinor - r.previousAmountMinor : null,
  };
}

export async function listRecurring(userId: string, opts: { refresh?: boolean } = {}): Promise<RecurringDTO[]> {
  if (opts.refresh) await refreshRecurring(userId);
  const rows = await db.select().from(R).where(eq(R.userId, userId)).orderBy(asc(R.nextDue));
  return rows.map(toRecurringDTO);
}

export async function setRecurringStatus(userId: string, id: string, status: "active" | "ignored" | "cancelled", remindDaysBefore?: number): Promise<RecurringDTO> {
  const [row] = await db
    .update(R)
    .set({ status, ...(remindDaysBefore !== undefined && { remindDaysBefore }), updatedAt: new Date() })
    .where(and(eq(R.userId, userId), eq(R.id, id)))
    .returning();
  if (!row) throw notFound("Recurring payment");
  return toRecurringDTO(row);
}

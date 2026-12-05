import { and, asc, eq, sql } from "drizzle-orm";
import { LIABILITY_KINDS, type AccountCreate, type AccountDTO } from "@life/core/finance";
import { db, schema, type Executor } from "../../lib/db";
import { recordEvent } from "../../lib/events";
import { notFound } from "../../lib/http";

export type AccountRow = typeof schema.finAccount.$inferSelect;

/** Accounts with live balances (opening balance + every non-deleted transaction). */
export async function listAccounts(userId: string, opts: { includeArchived?: boolean } = {}, exec: Executor = db): Promise<AccountDTO[]> {
  const t = schema.finTransaction;
  const a = schema.finAccount;
  const rows = await exec
    .select({
      account: a,
      total: sql<string>`coalesce(sum(${t.amountMinor}) filter (where ${t.deletedAt} is null), 0)`,
      count: sql<number>`count(${t.id}) filter (where ${t.deletedAt} is null)`.mapWith(Number),
    })
    .from(a)
    .leftJoin(t, eq(t.accountId, a.id))
    .where(and(eq(a.userId, userId), opts.includeArchived ? undefined : eq(a.archived, false)))
    .groupBy(a.id)
    .orderBy(asc(a.sort), asc(a.createdAt));
  return rows.map(({ account, total, count }) => toDTO(account, account.openingBalanceMinor + Number(total), count));
}

export function toDTO(a: AccountRow, balanceMinor: number, transactionCount = 0): AccountDTO {
  return {
    id: a.id,
    name: a.name,
    kind: a.kind,
    institution: a.institution,
    currency: a.currency,
    balanceMinor,
    aliases: a.aliases,
    creditLimitMinor: a.creditLimitMinor,
    dueDay: a.dueDay,
    statementDay: a.statementDay,
    last4: a.last4,
    archived: a.archived,
    transactionCount,
  };
}

export async function getAccount(userId: string, id: string, exec: Executor = db): Promise<AccountRow> {
  const [row] = await exec.select().from(schema.finAccount).where(and(eq(schema.finAccount.userId, userId), eq(schema.finAccount.id, id)));
  if (!row) throw notFound("Account");
  return row;
}

/** Cards and loans store what is owed as a negative balance; the form takes a positive "amount owed". */
function signedOpening(kind: string, amount: number): number {
  return (LIABILITY_KINDS as readonly string[]).includes(kind) ? -Math.abs(amount) : amount;
}

export async function createAccount(userId: string, input: AccountCreate, exec: Executor = db): Promise<AccountRow> {
  const [row] = await exec
    .insert(schema.finAccount)
    .values({
      userId,
      name: input.name,
      kind: input.kind,
      institution: input.institution ?? null,
      currency: input.currency,
      openingBalanceMinor: signedOpening(input.kind, input.openingBalanceMinor),
      openingDate: input.openingDate ?? null,
      aliases: input.aliases,
      creditLimitMinor: input.creditLimitMinor ?? null,
      statementDay: input.statementDay ?? null,
      dueDay: input.dueDay ?? null,
      last4: input.last4 ?? null,
    })
    .returning();
  await recordEvent(exec, { userId, module: "finance", kind: "finance.account.created", subjectId: row!.id, payload: { name: row!.name, kind: row!.kind } });
  return row!;
}

export async function updateAccount(userId: string, id: string, patch: Partial<AccountCreate> & { archived?: boolean }): Promise<AccountRow> {
  const current = await getAccount(userId, id);
  const kind = patch.kind ?? current.kind;
  const [row] = await db
    .update(schema.finAccount)
    .set({
      ...(patch.name !== undefined && { name: patch.name }),
      ...(patch.kind !== undefined && { kind: patch.kind }),
      ...(patch.institution !== undefined && { institution: patch.institution }),
      ...(patch.openingBalanceMinor !== undefined && { openingBalanceMinor: signedOpening(kind, patch.openingBalanceMinor) }),
      ...(patch.aliases !== undefined && { aliases: patch.aliases }),
      ...(patch.creditLimitMinor !== undefined && { creditLimitMinor: patch.creditLimitMinor }),
      ...(patch.statementDay !== undefined && { statementDay: patch.statementDay }),
      ...(patch.dueDay !== undefined && { dueDay: patch.dueDay }),
      ...(patch.last4 !== undefined && { last4: patch.last4 }),
      ...(patch.archived !== undefined && { archived: patch.archived }),
      updatedAt: new Date(),
    })
    .where(and(eq(schema.finAccount.userId, userId), eq(schema.finAccount.id, id)))
    .returning();
  await recordEvent(db, { userId, module: "finance", kind: "finance.account.updated", subjectId: id, payload: { before: current, after: row } });
  return row!;
}

/** The account a quick-add with no account named should land in: most used in the last 30 days. */
export async function defaultAccountId(userId: string, exec: Executor = db): Promise<string | null> {
  const t = schema.finTransaction;
  const [used] = await exec
    .select({ id: t.accountId, n: sql<number>`count(*)`.mapWith(Number) })
    .from(t)
    .innerJoin(schema.finAccount, eq(schema.finAccount.id, t.accountId))
    .where(and(eq(t.userId, userId), sql`${t.date} > current_date - 30`, sql`${t.amountMinor} < 0`, eq(schema.finAccount.archived, false), sql`${schema.finAccount.kind} in ('bank','cash','wallet','credit_card')`))
    .groupBy(t.accountId)
    .orderBy(sql`count(*) desc`)
    .limit(1);
  if (used) return used.id;
  const [first] = await exec
    .select({ id: schema.finAccount.id })
    .from(schema.finAccount)
    .where(and(eq(schema.finAccount.userId, userId), eq(schema.finAccount.archived, false), sql`${schema.finAccount.kind} in ('bank','cash','wallet','credit_card')`))
    .orderBy(asc(schema.finAccount.sort), asc(schema.finAccount.createdAt))
    .limit(1);
  return first?.id ?? null;
}

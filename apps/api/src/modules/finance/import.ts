import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import Papa from "papaparse";
import { readSheet } from "read-excel-file/node";
import { toISODate } from "@life/core";
import { detectColumns, fingerprint, normaliseMerchant, parseRows, type ColumnMapping, type ImportPreviewDTO, type ParsedRow } from "@life/core/finance";
import { db, schema } from "../../lib/db";
import { recordEvent } from "../../lib/events";
import { HttpError, notFound } from "../../lib/http";
import { getAccount } from "./accounts";
import { Categoriser } from "./categoriser";
import { refreshRecurring } from "./recurring";

const T = schema.finTransaction;
const U = schema.finImportUpload;
const MAX_ROWS = 20_000;

/** Read CSV or XLSX into a grid of strings (dates from Excel become YYYY-MM-DD). */
export async function readGrid(fileName: string, bytes: Buffer): Promise<string[][]> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    const rows = await readSheet(bytes);
    return (rows as unknown[][]).map((r) => r.map((c) => (c instanceof Date ? toISODate(new Date(c.getUTCFullYear(), c.getUTCMonth(), c.getUTCDate(), 12)) : c === null || c === undefined ? "" : String(c))));
  }
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
    const text = bytes.toString("utf8").replace(/^﻿/, "");
    const res = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
    return res.data.map((r) => r.map((c) => String(c ?? "")));
  }
  if (lower.endsWith(".xls")) throw new HttpError(422, "unsupported_file", "Old .xls files are not supported yet. In Excel, use Save As → .xlsx or .csv.");
  if (lower.endsWith(".pdf")) throw new HttpError(422, "unsupported_file", "PDF statements are coming soon. Download the CSV or Excel version from your bank for now.");
  throw new HttpError(422, "unsupported_file", "Upload a .csv or .xlsx statement.");
}

export async function createUpload(userId: string, fileName: string, bytes: Buffer): Promise<string> {
  if (bytes.byteLength > 10 * 1024 * 1024) throw new HttpError(413, "file_too_large", "Statements up to 10 MB, please.");
  const grid = (await readGrid(fileName, bytes)).slice(0, MAX_ROWS);
  if (grid.length < 2) throw new HttpError(422, "empty_file", "That file has no rows.");
  // Drop uploads older than a day.
  await db.delete(U).where(and(eq(U.userId, userId), sql`${U.createdAt} < now() - interval '1 day'`));
  const [row] = await db.insert(U).values({ userId, fileName, rows: grid }).returning({ id: U.id });
  return row!.id;
}

async function loadUpload(userId: string, uploadId: string) {
  const [u] = await db.select().from(U).where(and(eq(U.userId, userId), eq(U.id, uploadId)));
  if (!u) throw notFound("Upload");
  return u;
}

/** Which parsed rows are already in the account: exact fingerprint, or same amount within ±2 days with a similar description. */
async function markDuplicates(userId: string, accountId: string, rows: ParsedRow[]): Promise<boolean[]> {
  if (!rows.length) return [];
  const dates = rows.map((r) => r.date).sort();
  const existing = await db
    .select({ date: T.date, amountMinor: T.amountMinor, description: T.description, fingerprint: T.fingerprint })
    .from(T)
    .where(and(eq(T.userId, userId), eq(T.accountId, accountId), isNull(T.deletedAt), gte(T.date, dates[0]!), lte(T.date, dates[dates.length - 1]!)));
  const fps = new Set(existing.map((e) => e.fingerprint).filter(Boolean));
  const seenInFile = new Set<string>();
  return rows.map((r) => {
    const fp = fingerprint(accountId, r.date, r.amountMinor, r.description);
    if (fps.has(fp) || seenInFile.has(fp)) return true;
    seenInFile.add(fp);
    const key = normaliseMerchant(r.description).key;
    return existing.some((e) => e.amountMinor === r.amountMinor && Math.abs(new Date(e.date).getTime() - new Date(r.date).getTime()) <= 2 * 86_400_000 && (normaliseMerchant(e.description).key === key || e.fingerprint === null));
  });
}

export async function previewImport(userId: string, uploadId: string, accountId: string | null, mappingIn?: ColumnMapping): Promise<ImportPreviewDTO> {
  const u = await loadUpload(userId, uploadId);
  const grid = u.rows as string[][];
  const mapping = mappingIn ?? detectColumns(grid);
  const headerRow = mapping?.headerRow ?? 0;
  const base = { uploadId, fileName: u.fileName, headers: (grid[headerRow] ?? []).map(String), sampleRows: grid.slice(headerRow + 1, headerRow + 6).map((r) => r.map(String)), mapping };
  if (!mapping) return { ...base, parsedCount: 0, duplicateCount: 0, preview: [] };
  const account = accountId ? await getAccount(userId, accountId) : null;
  const { rows } = parseRows(grid, mapping, { isCreditCard: account?.kind === "credit_card" });
  const dup = account ? await markDuplicates(userId, account.id, rows) : rows.map(() => false);
  const categoriser = await Categoriser.forUser(userId);
  const preview = rows.slice(0, 50).map((r, i) => {
    const m = normaliseMerchant(r.description);
    const c = categoriser.categorise({ description: r.description, merchantKey: m.key, merchantName: m.name, amountMinor: r.amountMinor });
    return { date: r.date, description: r.description, amountMinor: r.amountMinor, duplicate: dup[i] ?? false, merchant: m.name, categoryName: categoriser.nameOf(c.categoryId) };
  });
  return { ...base, parsedCount: rows.length, duplicateCount: dup.filter(Boolean).length, preview };
}

export async function commitImport(userId: string, uploadId: string, accountId: string, mapping: ColumnMapping): Promise<{ imported: number; duplicates: number; aiCategorised: number; needsReview: number }> {
  const u = await loadUpload(userId, uploadId);
  const account = await getAccount(userId, accountId);
  const { rows } = parseRows(u.rows as string[][], mapping, { isCreditCard: account.kind === "credit_card" });
  if (!rows.length) throw new HttpError(422, "nothing_to_import", "No transactions found with that column mapping.");
  const dup = await markDuplicates(userId, accountId, rows);
  const fresh = rows.filter((_, i) => !dup[i]);
  const categoriser = await Categoriser.forUser(userId);

  const prepared = fresh.map((r) => {
    const m = normaliseMerchant(r.description);
    const c = categoriser.categorise({ description: r.description, merchantKey: m.key, merchantName: m.name, amountMinor: r.amountMinor });
    return { r, m, c };
  });
  const unknown = prepared.map((p, i) => ({ p, i })).filter(({ p }) => !p.c.categoryId);
  const aiMap = await categoriser.categoriseWithAI(unknown.map(({ p }) => ({ description: p.r.description, merchantKey: p.m.key, merchantName: p.m.name, amountMinor: p.r.amountMinor })));
  unknown.forEach(({ i }, k) => {
    const id = aiMap.get(k);
    if (id) prepared[i]!.c = { categoryId: id, source: "ai" };
  });

  const result = await db.transaction(async (tx) => {
    const [batch] = await tx
      .insert(schema.finImportBatch)
      .values({ userId, accountId, fileName: u.fileName, rowCount: rows.length, importedCount: prepared.length, duplicateCount: rows.length - prepared.length, mapping: mapping as unknown as Record<string, unknown> })
      .returning({ id: schema.finImportBatch.id });
    for (let i = 0; i < prepared.length; i += 500) {
      await tx
        .insert(T)
        .values(
          prepared.slice(i, i + 500).map(({ r, m, c }) => ({
            userId,
            accountId,
            date: r.date,
            amountMinor: r.amountMinor,
            currency: account.currency,
            description: r.description.slice(0, 200),
            merchantKey: m.key || null,
            merchantName: m.name,
            categoryId: c.categoryId ?? categoriser.uncategorisedId,
            categorySource: c.source,
            needsReview: !c.categoryId,
            source: "import" as const,
            fingerprint: fingerprint(accountId, r.date, r.amountMinor, r.description),
            importBatchId: batch!.id,
          })),
        )
        .onConflictDoNothing();
    }
    await tx.delete(U).where(eq(U.id, uploadId));
    await recordEvent(tx, { userId, module: "finance", kind: "finance.import.completed", subjectId: batch!.id, payload: { fileName: u.fileName, account: account.name, imported: prepared.length, duplicates: rows.length - prepared.length } });
    return { imported: prepared.length, duplicates: rows.length - prepared.length, aiCategorised: aiMap.size, needsReview: prepared.filter((p) => !p.c.categoryId).length };
  });
  await refreshRecurring(userId);
  return result;
}

/**
 * Statement import: detect which column is which in any bank CSV/XLSX, parse
 * dates and amounts, and build a fingerprint for de-duplication.
 */
import { parseAmountToMinor } from "../money";
import { toISODate, type ISODate } from "../dates";

export interface ColumnMapping {
  date: number;
  description: number;
  /** Either a single signed amount column… */
  amount?: number;
  /** …or separate debit and credit columns. */
  debit?: number;
  credit?: number;
  /** Optional "Dr"/"Cr" indicator column paired with `amount`. */
  drCr?: number;
  balance?: number;
  reference?: number;
  dateFormat: DateFormat;
  /** Index of the header row in the raw rows. */
  headerRow: number;
}

export type DateFormat = "DMY" | "MDY" | "YMD";

const H = {
  date: /^(txn |transaction |value |posting |tran )?date$|^date$|^dt$|txn date|transaction date|value dt|posted/i,
  description: /narration|description|particulars|details|remarks|transaction details|merchant|payee/i,
  debit: /debit|withdrawal|dr\.? ?amount|withdrawal amt|paid out|money out/i,
  credit: /credit|deposit|cr\.? ?amount|deposit amt|paid in|money in/i,
  amount: /^amount|txn amount|transaction amount|amount \(inr\)|amount\(inr\)|^amt/i,
  drCr: /^(dr ?\/ ?cr|cr ?\/ ?dr|type|dr\/cr|debit\/credit)$/i,
  balance: /balance|closing/i,
  reference: /ref|chq|cheque|utr/i,
};

/** Find the header row (first row with a date-like and a description-like cell) and map columns. */
export function detectColumns(rows: string[][]): ColumnMapping | null {
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const row = (rows[r] ?? []).map((c) => String(c ?? "").trim());
    const find = (re: RegExp, exclude: number[] = []) => row.findIndex((c, i) => !exclude.includes(i) && re.test(c));
    const date = find(H.date);
    const description = find(H.description);
    if (date < 0 || description < 0) continue;
    const balance = find(H.balance);
    const debit = find(H.debit, [balance]);
    const credit = find(H.credit, [balance, debit]);
    const amount = find(H.amount, [balance, debit, credit]);
    const drCr = find(H.drCr);
    const reference = find(H.reference, [date, description, balance]);
    if (amount < 0 && (debit < 0 || credit < 0)) continue;
    const sample = rows.slice(r + 1, r + 30).map((x) => String(x[date] ?? ""));
    return {
      headerRow: r,
      date,
      description,
      ...(debit >= 0 && credit >= 0 ? { debit, credit } : { amount }),
      ...(drCr >= 0 ? { drCr } : {}),
      ...(balance >= 0 ? { balance } : {}),
      ...(reference >= 0 ? { reference } : {}),
      dateFormat: guessDateFormat(sample),
    };
  }
  return null;
}

export function guessDateFormat(samples: string[]): DateFormat {
  let firstOver12 = 0;
  let secondOver12 = 0;
  for (const s of samples) {
    if (/^\d{4}[-/.]/.test(s.trim())) return "YMD";
    const m = s.trim().match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ]/);
    if (!m) continue;
    if (Number(m[1]) > 12) firstOver12++;
    if (Number(m[2]) > 12) secondOver12++;
  }
  // Indian statements are day-first unless the data proves otherwise.
  return secondOver12 > firstOver12 ? "MDY" : "DMY";
}

const MON: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

export function parseStatementDate(raw: string | number, fmt: DateFormat): ISODate | null {
  if (typeof raw === "number") {
    // Excel serial date
    const d = new Date(Math.round((raw - 25569) * 86_400_000));
    return toISODate(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12));
  }
  const s = raw.trim();
  if (!s) return null;
  const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return mk(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = s.match(/^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/. ,]+(\d{2,4})/i);
  if (m && m[2] && MON[m[2].toLowerCase()] !== undefined) return mk(year(m[3]!), MON[m[2].toLowerCase()]!, Number(m[1]));
  m = s.match(/^([a-z]{3})[a-z]* (\d{1,2}),? (\d{4})/i);
  if (m && m[1] && MON[m[1].toLowerCase()] !== undefined) return mk(Number(m[3]), MON[m[1].toLowerCase()]!, Number(m[2]));
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    return fmt === "MDY" ? mk(year(m[3]!), a - 1, b) : mk(year(m[3]!), b - 1, a);
  }
  return null;
}

function mk(y: number, mIdx: number, d: number): ISODate | null {
  const dt = new Date(y, mIdx, d, 12);
  if (Number.isNaN(dt.getTime()) || dt.getMonth() !== mIdx) return null;
  return toISODate(dt);
}

export interface ParsedRow {
  date: ISODate;
  description: string;
  /** Signed: negative = money out of the account. */
  amountMinor: number;
  balanceMinor: number | null;
  reference: string | null;
  rowIndex: number;
}

export interface ParseResult {
  rows: ParsedRow[];
  skipped: Array<{ rowIndex: number; reason: string }>;
}

function cellAmount(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(/\s?(dr|cr)\.?$/i, "");
  if (!s || s === "-" ) return null;
  const neg = /^\(.*\)$/.test(s);
  const n = parseAmountToMinor(s.replace(/[()]/g, ""));
  return n === null ? null : neg ? -n : n;
}

export function parseRows(rows: unknown[][], map: ColumnMapping, opts: { isCreditCard?: boolean } = {}): ParseResult {
  const out: ParsedRow[] = [];
  const skipped: ParseResult["skipped"] = [];
  for (let r = map.headerRow + 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const rawDate = row[map.date] as string | number | undefined;
    if (rawDate === undefined || rawDate === null || String(rawDate).trim() === "") continue;
    const date = parseStatementDate(rawDate as string | number, map.dateFormat);
    if (!date) { skipped.push({ rowIndex: r, reason: "unreadable date" }); continue; }
    const description = String(row[map.description] ?? "").replace(/\s+/g, " ").trim();
    let amount: number | null = null;
    if (map.debit !== undefined && map.credit !== undefined) {
      const d = cellAmount(row[map.debit]);
      const c = cellAmount(row[map.credit]);
      if (d && Math.abs(d) > 0) amount = -Math.abs(d);
      else if (c && Math.abs(c) > 0) amount = Math.abs(c);
    } else if (map.amount !== undefined) {
      amount = cellAmount(row[map.amount]);
      const raw = String(row[map.amount] ?? "");
      const flag = map.drCr !== undefined ? String(row[map.drCr] ?? "") : raw;
      if (amount !== null) {
        if (/\bdr\b|debit/i.test(flag)) amount = -Math.abs(amount);
        else if (/\bcr\b|credit/i.test(flag)) amount = Math.abs(amount);
        // Credit-card statements list purchases as positive numbers.
        else if (opts.isCreditCard) amount = -amount;
      }
    }
    if (amount === null || amount === 0) { skipped.push({ rowIndex: r, reason: "no amount" }); continue; }
    out.push({
      date,
      description,
      amountMinor: amount,
      balanceMinor: map.balance !== undefined ? cellAmount(row[map.balance]) : null,
      reference: map.reference !== undefined ? String(row[map.reference] ?? "").trim() || null : null,
      rowIndex: r,
    });
  }
  return { rows: out, skipped };
}

/** Stable fingerprint used to skip rows already imported. */
export function fingerprint(accountId: string, date: ISODate, amountMinor: number, description: string): string {
  const d = description.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
  return `${accountId}:${date}:${amountMinor}:${d}`;
}

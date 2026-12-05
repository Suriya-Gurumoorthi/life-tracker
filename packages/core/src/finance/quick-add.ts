/**
 * Deterministic parser for one-line entries such as
 *   "chai 40 cash", "uber 320 yesterday", "salary 85000", "dinner at toit 2.4k hdfc card".
 * It is the offline baseline; the AI parser (apps/api) improves on it and
 * falls back to it when no model is configured or the call fails.
 */
import { parseAmountToMinor } from "../money";
import { addDays, fromISODate, toISODate, type ISODate } from "../dates";
import { categoriseByKeyword } from "./categories";
import { normaliseMerchant } from "./merchant";

export interface AccountHint {
  id: string;
  name: string;
  kind: string;
  /** Extra words that refer to this account, e.g. ["hdfc", "salary account"]. */
  aliases?: string[];
}

export interface QuickAddParse {
  amountMinor: number | null;
  direction: "expense" | "income";
  date: ISODate;
  description: string;
  merchant: string;
  categorySlug: string | null;
  accountId: string | null;
  /** 0..1, how sure the parser is that the fields are right. */
  confidence: number;
  source: "rules" | "ai";
}

const INCOME_WORDS = /\b(salary|received|got|credited|refund|cashback|income|earned|bonus|interest|dividend)\b/i;
const FILLER = new Set(["spent", "paid", "pay", "for", "on", "at", "to", "from", "via", "using", "with", "rs", "rs.", "inr", "rupees", "bucks", "today", "yesterday", "and", "the", "a", "an", "in", "by", "my", "i", "got", "received", "credited"]);
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function parseQuickAdd(input: string, today: ISODate, accounts: AccountHint[] = []): QuickAddParse {
  let text = ` ${input.trim()} `;
  let confidence = 0.5;

  // Date
  let date = today;
  const lower = text.toLowerCase();
  if (/\bday before yesterday\b/.test(lower)) { date = addDays(today, -2); text = text.replace(/day before yesterday/i, " "); }
  else if (/\byesterday\b|\byday\b/.test(lower)) { date = addDays(today, -1); text = text.replace(/yesterday|yday/i, " "); }
  else if (/\btoday\b/.test(lower)) { text = text.replace(/today/i, " "); }
  else {
    const wd = WEEKDAYS.findIndex((w) => new RegExp(`\\b(last |on )?${w}\\b`).test(lower));
    if (wd >= 0) {
      const t = fromISODate(today).getDay();
      const back = ((t - wd + 7) % 7) || 7;
      date = addDays(today, -back);
      text = text.replace(new RegExp(`(last |on )?${WEEKDAYS[wd]}`, "i"), " ");
    } else {
      const dm = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
      const slash = lower.match(/\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{2,4}))?\b/);
      if (dm?.[1] && dm[2]) {
        const d = fromISODate(today);
        const cand = new Date(d.getFullYear(), MONTHS.indexOf(dm[2]), Number(dm[1]), 12);
        if (cand > d) cand.setFullYear(cand.getFullYear() - 1);
        date = toISODate(cand);
        text = text.replace(dm[0], " ");
      } else if (slash?.[1] && slash[2] && !/\d[.]\d{1,2}\s*[kl]?\b/.test(slash[0].replace(/\//g, "x"))) {
        const d = fromISODate(today);
        const yr = slash[3] ? (slash[3].length === 2 ? 2000 + Number(slash[3]) : Number(slash[3])) : d.getFullYear();
        const cand = new Date(yr, Number(slash[2]) - 1, Number(slash[1]), 12);
        if (!Number.isNaN(cand.getTime())) { date = toISODate(cand); text = text.replace(slash[0], " "); }
      }
    }
  }

  // Amount: first token that parses as money (supports 2.4k, 1L, ₹450, 1,200)
  let amountMinor: number | null = null;
  const amountRe = /(?:₹|rs\.?|inr)?\s?(\d[\d,]*(?:\.\d+)?\s?(?:k|l|lakh|lakhs|cr)?)(?![\w])/i;
  const am = text.match(amountRe);
  if (am?.[1]) {
    amountMinor = parseAmountToMinor(am[1].replace(/\s/g, ""));
    if (amountMinor !== null) { text = text.replace(am[0], " "); confidence += 0.2; }
  }

  // Account
  let accountId: string | null = null;
  const t2 = text.toLowerCase();
  let best = 0;
  for (const a of accounts) {
    const words = [a.name, ...(a.aliases ?? []), ...(a.kind === "cash" ? ["cash"] : []), ...(a.kind === "credit_card" ? ["card", "credit card", "cc"] : [])]
      .map((w) => w.toLowerCase().trim())
      .filter(Boolean);
    for (const w of words) {
      if (new RegExp(`\\b${escapeRe(w)}\\b`).test(t2) && w.length > best) {
        best = w.length;
        accountId = a.id;
      }
    }
  }
  if (accountId) {
    const a = accounts.find((x) => x.id === accountId)!;
    for (const w of [a.name, ...(a.aliases ?? []), "credit card", "card", "cash", "cc"]) {
      text = text.replace(new RegExp(`\\b${escapeRe(w)}\\b`, "i"), " ");
    }
    confidence += 0.1;
  }

  const direction: "expense" | "income" = INCOME_WORDS.test(input) ? "income" : "expense";
  const words = text.split(/\s+/).filter((w) => w && !FILLER.has(w.toLowerCase()));
  const description = words.join(" ").trim() || (direction === "income" ? "Income" : "Expense");
  const merchant = normaliseMerchant(description).name;
  const categorySlug = categoriseByKeyword(`${input}`) ?? null;
  if (categorySlug) confidence += 0.15;

  return { amountMinor, direction, date, description: capitalise(description), merchant, categorySlug, accountId, confidence: Math.min(1, confidence), source: "rules" };
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function capitalise(s: string): string {
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}

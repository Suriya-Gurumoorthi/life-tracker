/**
 * Money is always an integer number of minor units (paise for INR) plus an
 * ISO-4217 currency code. Floating point never touches a stored amount.
 */
export type CurrencyCode = string;

export interface Money {
  amountMinor: number;
  currency: CurrencyCode;
}

const MINOR_DIGITS: Record<string, number> = { INR: 2, USD: 2, EUR: 2, GBP: 2, JPY: 0, AED: 2, SGD: 2 };

export function minorDigits(currency: CurrencyCode): number {
  return MINOR_DIGITS[currency] ?? 2;
}

/** Parse a user-typed amount ("1,240.50", "1.2k", "2L", "₹ 450") into minor units. */
export function parseAmountToMinor(input: string, currency: CurrencyCode = "INR"): number | null {
  const s = input.trim().toLowerCase().replace(/[₹$€£,\s]/g, "").replace(/^rs\.?/, "").replace(/^inr/, "");
  const m = s.match(/^(-?\d+(?:\.\d+)?)(k|l|lakh|lakhs|cr|crore|crores)?$/);
  if (!m || m[1] === undefined) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  const mult =
    m[2] === "k" ? 1_000 : m[2] && m[2].startsWith("l") ? 100_000 : m[2] && m[2].startsWith("c") ? 10_000_000 : 1;
  return Math.round(n * mult * 10 ** minorDigits(currency));
}

export function toMajor(amountMinor: number, currency: CurrencyCode = "INR"): number {
  return amountMinor / 10 ** minorDigits(currency);
}

export function fromMajor(amount: number, currency: CurrencyCode = "INR"): number {
  return Math.round(amount * 10 ** minorDigits(currency));
}

export interface FormatMoneyOptions {
  /** Show "+" for positive values. */
  signed?: boolean;
  /** Compact Indian notation: 1.2L, 3.4Cr. */
  compact?: boolean;
  /** Drop the paise when the value is whole. Default true. */
  trimZeroMinor?: boolean;
  locale?: string;
}

/** Format with Indian digit grouping for INR (12,34,567.00) and locale grouping otherwise. */
export function formatMoney(amountMinor: number, currency: CurrencyCode = "INR", opts: FormatMoneyOptions = {}): string {
  const { signed = false, compact = false, trimZeroMinor = true } = opts;
  const locale = opts.locale ?? (currency === "INR" ? "en-IN" : "en-US");
  const major = toMajor(amountMinor, currency);
  const abs = Math.abs(major);
  let body: string;
  if (compact && currency === "INR" && abs >= 100_000) {
    body =
      abs >= 10_000_000
        ? `${trimNum(abs / 10_000_000)}Cr`
        : `${trimNum(abs / 100_000)}L`;
    body = symbolFor(currency, locale) + body;
  } else if (compact && abs >= 1_000_000) {
    body = new Intl.NumberFormat(locale, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(abs);
  } else {
    const whole = Number.isInteger(abs);
    body = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: trimZeroMinor && whole ? 0 : minorDigits(currency),
      maximumFractionDigits: minorDigits(currency),
    }).format(abs);
  }
  const sign = major < 0 ? "−" : signed && major > 0 ? "+" : "";
  return sign + body;
}

function trimNum(n: number): string {
  return n >= 100 ? n.toFixed(0) : n.toFixed(2).replace(/\.?0+$/, "");
}

function symbolFor(currency: CurrencyCode, locale: string): string {
  const parts = new Intl.NumberFormat(locale, { style: "currency", currency }).formatToParts(0);
  return parts.find((p) => p.type === "currency")?.value ?? currency;
}

export function sumMinor(values: number[]): number {
  let t = 0;
  for (const v of values) t += v;
  return t;
}

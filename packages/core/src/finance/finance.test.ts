import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "./quick-add";
import { normaliseMerchant } from "./merchant";
import { detectRecurring } from "./recurring";
import { computeSafeToSpend } from "./safe-to-spend";
import { detectColumns, parseRows } from "./import";
import { categoriseByKeyword } from "./categories";
import { payCycleFor } from "../dates";
import { formatMoney, parseAmountToMinor } from "../money";

describe("money", () => {
  it("parses Indian shorthand", () => {
    expect(parseAmountToMinor("2.4k")).toBe(240_000);
    expect(parseAmountToMinor("1L")).toBe(10_000_000);
    expect(parseAmountToMinor("₹1,240.50")).toBe(124_050);
    expect(parseAmountToMinor("abc")).toBeNull();
  });
  it("formats with lakh grouping", () => {
    expect(formatMoney(123_456_700)).toBe("₹12,34,567");
    expect(formatMoney(-45_000)).toBe("−₹450");
    expect(formatMoney(250_000_000, "INR", { compact: true })).toBe("₹25L");
  });
});

describe("pay cycle", () => {
  it("runs payday to payday", () => {
    expect(payCycleFor("2026-12-05", 1)).toEqual({ start: "2026-12-01", end: "2027-01-01", days: 31 });
    expect(payCycleFor("2026-12-05", 7)).toEqual({ start: "2026-11-07", end: "2026-12-07", days: 30 });
  });
  it("clamps payday 31 to month end", () => {
    expect(payCycleFor("2026-03-01", 31)).toEqual({ start: "2026-02-28", end: "2026-03-31", days: 31 });
  });
});

describe("quick add", () => {
  const accounts = [
    { id: "a-cash", name: "Cash", kind: "cash" },
    { id: "a-hdfc", name: "HDFC Savings", kind: "bank", aliases: ["hdfc"] },
    { id: "a-card", name: "ICICI Amazon Pay", kind: "credit_card", aliases: ["icici card"] },
  ];
  it("parses amount, account and category", () => {
    const r = parseQuickAdd("chai 40 cash", "2026-12-05", accounts);
    expect(r.amountMinor).toBe(4_000);
    expect(r.accountId).toBe("a-cash");
    expect(r.categorySlug).toBe("coffee_snacks");
    expect(r.direction).toBe("expense");
  });
  it("handles yesterday and k", () => {
    const r = parseQuickAdd("uber 1.2k yesterday hdfc", "2026-12-05", accounts);
    expect(r.amountMinor).toBe(120_000);
    expect(r.date).toBe("2026-12-04");
    expect(r.accountId).toBe("a-hdfc");
    expect(r.categorySlug).toBe("cabs");
  });
  it("detects income", () => {
    const r = parseQuickAdd("salary 85000 received", "2026-12-01", accounts);
    expect(r.direction).toBe("income");
    expect(r.categorySlug).toBe("salary");
  });
});

describe("merchant", () => {
  it("cleans UPI narrations", () => {
    expect(normaliseMerchant("UPI/DR/412345678901/SWIGGY/YESB/swiggy.upi@ybl/Payment").name).toBe("Swiggy");
    expect(normaliseMerchant("UPI/DR/412300001111/RAHUL SHARMA/SBIN/rahul.s@oksbi/").name).toBe("Rahul Sharma");
  });
  it("categorises by keyword", () => {
    expect(categoriseByKeyword("ZEPTO MARKETPLACE")).toBe("groceries");
    expect(categoriseByKeyword("NETFLIX.COM")).toBe("subscriptions");
  });
});

describe("recurring", () => {
  it("finds a monthly subscription", () => {
    const items = ["2026-09-12", "2026-10-12", "2026-11-12"].map((date) => ({ merchantKey: "netflix", merchantName: "Netflix", date, amountMinor: -64_900 }));
    const r = detectRecurring(items, "2026-12-05");
    expect(r).toHaveLength(1);
    expect(r[0]!.cadence).toBe("monthly");
    expect(r[0]!.nextDue).toBe("2026-12-12");
  });
  it("ignores random spends", () => {
    const items = ["2026-11-01", "2026-11-03", "2026-11-20"].map((date) => ({ merchantKey: "swiggy", merchantName: "Swiggy", date, amountMinor: -40_000 }));
    expect(detectRecurring(items, "2026-12-05")).toHaveLength(0);
  });
});

describe("safe to spend", () => {
  it("reserves bills and spreads the rest", () => {
    const r = computeSafeToSpend({
      today: "2026-12-05", cycleEnd: "2027-01-01", liquidBalanceMinor: 5_000_000, creditCardOutstandingMinor: 1_000_000,
      commitments: [{ label: "Rent", amountMinor: 2_200_000, dueDate: "2026-12-10", kind: "bill" }],
      goalSetAsideMinor: 0, bufferMinor: 0, spentTodayMinor: 0,
    });
    expect(r.daysLeft).toBe(27);
    expect(r.availableMinor).toBe(1_800_000);
    expect(r.safeTodayMinor).toBe(Math.floor(1_800_000 / 27 / 100) * 100);
  });
});

describe("statement import", () => {
  it("maps an HDFC-style statement", () => {
    const rows = [
      ["HDFC BANK Ltd."],
      ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"],
      ["01/11/26", "NEFT-ACME TECH-SALARY NOV", "N123", "01/11/26", "", "85,000.00", "1,20,000.00"],
      ["03/11/26", "UPI-SWIGGY-swiggy@ybl", "412", "03/11/26", "450.00", "", "1,19,550.00"],
    ];
    const map = detectColumns(rows);
    expect(map).not.toBeNull();
    const { rows: parsed } = parseRows(rows, map!);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ date: "2026-11-01", amountMinor: 8_500_000 });
    expect(parsed[1]).toMatchObject({ date: "2026-11-03", amountMinor: -45_000 });
  });
});

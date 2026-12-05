/**
 * Realistic sample data: ~3 months of a salaried Bengaluru household.
 * Everything is tagged source = "demo" and can be removed in one click.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { addDays, fromISODate, payCycleFor, toISODate, todayIn } from "@life/core";
import { db, schema } from "../../lib/db";
import { getSettings } from "../../lib/settings";
import { createAccount } from "./accounts";
import { Categoriser } from "./categoriser";
import { createTransaction } from "./transactions";
import { refreshRecurring } from "./recurring";

function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const rupees = (n: number) => Math.round(n) * 100;

export async function loadDemoData(userId: string): Promise<{ transactions: number }> {
  const settings = await getSettings(userId);
  const today = todayIn(settings.timeZone);
  const payday = settings.paydayOfMonth;
  const start = payCycleFor(addDays(today, -95), payday).start;
  const r = rng(20261205);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)]!;
  const between = (lo: number, hi: number) => lo + r() * (hi - lo);
  const ref = () => String(Math.floor(400_000_000_000 + r() * 99_999_999_999));

  return db.transaction(async (tx) => {
    const bank = await createAccount(userId, { name: "HDFC Savings", kind: "bank", institution: "HDFC Bank", currency: "INR", openingBalanceMinor: rupees(58_000), openingDate: start, aliases: ["hdfc", "bank"], last4: "2291" }, tx);
    const card = await createAccount(userId, { name: "ICICI Amazon Pay", kind: "credit_card", institution: "ICICI Bank", currency: "INR", openingBalanceMinor: 0, openingDate: start, aliases: ["card", "icici", "amazon card"], creditLimitMinor: rupees(200_000), statementDay: 28, dueDay: 15, last4: "4417" }, tx);
    const cash = await createAccount(userId, { name: "Cash", kind: "cash", currency: "INR", openingBalanceMinor: rupees(2_500), openingDate: start, aliases: ["cash"] }, tx);
    const invest = await createAccount(userId, { name: "Zerodha Coin", kind: "investment", institution: "Zerodha", currency: "INR", openingBalanceMinor: rupees(240_000), openingDate: start, aliases: ["zerodha", "mf"] }, tx);
    const loan = await createAccount(userId, { name: "Bike loan", kind: "loan", institution: "Bajaj Finance", currency: "INR", openingBalanceMinor: rupees(48_000), openingDate: start, aliases: [] }, tx);

    await tx
      .insert(schema.moduleState)
      .values({ userId, moduleKey: "finance", settings: { demoAccountIds: [bank.id, card.id, cash.id, invest.id, loan.id] } })
      .onConflictDoUpdate({ target: [schema.moduleState.userId, schema.moduleState.moduleKey], set: { settings: { demoAccountIds: [bank.id, card.id, cash.id, invest.id, loan.id] } } });

    const categoriser = await Categoriser.forUser(userId, tx);
    let count = 0;
    let cardBalance = 0;
    const add = async (date: string, accountId: string, amount: number, description: string, extra: { transferTo?: string; merchant?: string } = {}) => {
      if (date > today) return;
      await createTransaction(userId, { accountId, date, amountMinor: amount, description, merchant: extra.merchant ?? null, transferAccountId: extra.transferTo ?? null, tags: [] }, { source: "demo", categoriser, exec: tx, log: false });
      if (accountId === card.id) cardBalance += amount;
      if (extra.transferTo === card.id) cardBalance += Math.abs(amount);
      count++;
    };
    const upi = (merchant: string, handle: string) => `UPI/DR/${ref()}/${merchant}/YESB/${handle}/Payment`;

    for (let d = start; d <= today; d = addDays(d, 1)) {
      const dt = fromISODate(d);
      const dom = dt.getDate();
      const dow = dt.getDay();
      const dim = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      const isPayday = dom === Math.min(payday, dim);

      // Monthly
      if (isPayday) await add(d, bank.id, rupees(92_000), "NEFT-CITI0000002-ACME TECHNOLOGIES PVT LTD-SALARY", { merchant: "Acme Technologies (salary)" });
      if (dom === 2) await add(d, bank.id, -rupees(5_000), upi("AMMA", "amma.k@oksbi"), { merchant: "Amma" });
      if (dom === 2) await add(d, card.id, -rupees(1_499), "CULTFIT BANGALORE IN");
      if (dom === 3) await add(d, bank.id, -rupees(24_000), "NOBROKER RENT PAYMENT RAMESH KUMAR", { merchant: "Rent (NoBroker)" });
      if (dom === 5) await add(d, bank.id, -rupees(10_000), "ACH/ZERODHA COIN SIP", { transferTo: invest.id });
      if (dom === 7) await add(d, bank.id, -rupees(4_200), "NACH/BAJAJ FINANCE LTD/EMI", { merchant: "Bajaj Finance EMI" });
      if (dom === 10) await add(d, bank.id, -rupees(999), "BBPS/AIRTEL XSTREAM FIBER/BILLPAY");
      if (dom === 12) await add(d, card.id, -rupees(649), "NETFLIX.COM MUMBAI IN");
      if (dom === 15) await add(d, card.id, -rupees(119), "SPOTIFY INDIA MUMBAI IN");
      if (dom === 15 && cardBalance < 0) await add(d, bank.id, cardBalance, "CC PAYMENT ICICI AMAZON PAY 4417", { transferTo: card.id });
      if (dom === 20) await add(d, bank.id, -rupees(between(1_150, 1_950)), "BBPS/BESCOM ELECTRICITY BILL");
      if (dom === 24) await add(d, bank.id, -rupees(349), upi("RELIANCE JIO", "jio@ybl"), { merchant: "Jio" });
      if (dom === 9 || dom === 24) await add(d, bank.id, -rupees(3_000), "ATM CASH WITHDRAWAL NWD KORAMANGALA", { transferTo: cash.id });

      // Daily life
      if (r() < 0.45) {
        const m = pick([["SWIGGY", "swiggy@ybl"], ["ZOMATO", "zomato@hdfcbank"], ["SWIGGY", "swiggy@ybl"]] as const);
        await add(d, r() < 0.5 ? card.id : bank.id, -rupees(between(240, 680)), r() < 0.5 ? upi(m[0], m[1]) : `${m[0]} BANGALORE IN`);
      }
      if (r() < 0.3) {
        const m = pick(["ZEPTO MARKETPLACE", "BLINKIT", "BIGBASKET", "SWIGGY INSTAMART", "DMART KORAMANGALA"]);
        await add(d, bank.id, -rupees(between(280, m.includes("DMART") ? 3_200 : 1_400)), upi(m, "pay@ybl"), { merchant: undefined });
      }
      if (r() < 0.55 && dow !== 0) await add(d, r() < 0.85 ? bank.id : cash.id, -rupees(between(85, 420)), upi(pick(["UBER INDIA", "OLA CABS", "RAPIDO"]), "ride@axl"));
      if (r() < 0.55) await add(d, cash.id, -rupees(pick([20, 30, 40, 60, 120, 180])), pick(["Chai", "Tea and snacks", "Filter coffee", "Bakery"]));
      if (r() < 0.12) await add(d, card.id, -rupees(between(320, 480)), "STARBUCKS COFFEE INDIRANAGAR");
      if ((dow === 5 || dow === 6) && r() < 0.45) await add(d, card.id, -rupees(between(900, 3_200)), pick(["TOIT BREWPUB BANGALORE", "TRUFFLES RESTAURANT", "MEGHANA FOODS BIRYANI", "THIRD WAVE COFFEE ROASTERS"]));
      if (r() < 0.13) await add(d, card.id, -rupees(between(299, 3_800)), pick(["AMAZON PAY INDIA PVT LTD", "FLIPKART INTERNET", "MYNTRA DESIGNS"]));
      if (r() < 0.09) await add(d, bank.id, -rupees(between(600, 1_600)), "INDIAN OIL PETROL PUMP HSR");
      if (r() < 0.05) await add(d, card.id, -rupees(between(450, 980)), "BOOKMYSHOW MUMBAI");
      if (r() < 0.05) await add(d, bank.id, -rupees(between(180, 900)), upi("PHARMEASY", "pharmeasy@icici"));
      if (r() < 0.03) await add(d, card.id, rupees(pick([599, 1_249, 349])), "REFUND AMAZON PAY INDIA");
    }

    // Goals and budgets
    const [ef] = await tx.insert(schema.finGoal).values({ userId, name: "Emergency fund", icon: "shield", targetMinor: rupees(300_000), monthlyContributionMinor: rupees(10_000) }).returning();
    const [trip] = await tx.insert(schema.finGoal).values({ userId, name: "Goa trip", icon: "plane", targetMinor: rupees(45_000), targetDate: toISODate(new Date(fromISODate(today).getFullYear() + (fromISODate(today).getMonth() >= 2 ? 1 : 0), 2, 15, 12)), monthlyContributionMinor: rupees(8_000) }).returning();
    await tx.insert(schema.finGoalContribution).values([
      { userId, goalId: ef!.id, amountMinor: rupees(120_000), date: start, note: "Starting balance" },
      { userId, goalId: ef!.id, amountMinor: rupees(10_000), date: addDays(start, 31) },
      { userId, goalId: ef!.id, amountMinor: rupees(10_000), date: addDays(start, 62) },
      { userId, goalId: trip!.id, amountMinor: rupees(8_000), date: addDays(start, 35) },
      { userId, goalId: trip!.id, amountMinor: rupees(8_000), date: addDays(start, 66) },
    ]);
    const cat = (slug: string) => categoriser.bySlug(slug)?.id ?? null;
    await tx.insert(schema.finBudget).values(
      [
        { userId, categoryId: null, amountMinor: rupees(48_000) },
        { userId, categoryId: cat("food_delivery"), amountMinor: rupees(6_000) },
        { userId, categoryId: cat("groceries"), amountMinor: rupees(9_000) },
        { userId, categoryId: cat("shopping"), amountMinor: rupees(5_000) },
        { userId, categoryId: cat("cabs"), amountMinor: rupees(4_000) },
        { userId, categoryId: cat("dining_out"), amountMinor: rupees(5_000) },
      ].filter((b) => b.categoryId !== undefined),
    ).onConflictDoNothing();
    return { transactions: count };
  }).then(async (res) => {
    await refreshRecurring(userId);
    return res;
  });
}

export async function removeDemoData(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [state] = await tx.select().from(schema.moduleState).where(and(eq(schema.moduleState.userId, userId), eq(schema.moduleState.moduleKey, "finance")));
    const ids = ((state?.settings as { demoAccountIds?: string[] } | undefined)?.demoAccountIds ?? []).filter(Boolean);
    await tx.delete(schema.finTransaction).where(and(eq(schema.finTransaction.userId, userId), eq(schema.finTransaction.source, "demo")));
    if (ids.length) {
      // Keep any demo account the user has since put real transactions in.
      const used = await tx.select({ id: schema.finTransaction.accountId }).from(schema.finTransaction).where(and(eq(schema.finTransaction.userId, userId), inArray(schema.finTransaction.accountId, ids))).groupBy(schema.finTransaction.accountId);
      const removable = ids.filter((id) => !used.some((u) => u.id === id));
      if (removable.length) await tx.delete(schema.finAccount).where(and(eq(schema.finAccount.userId, userId), inArray(schema.finAccount.id, removable)));
    }
    await tx.delete(schema.finGoal).where(and(eq(schema.finGoal.userId, userId), inArray(schema.finGoal.name, ["Emergency fund", "Goa trip"])));
    await tx.delete(schema.finBudget).where(eq(schema.finBudget.userId, userId));
    await tx.delete(schema.finRecurring).where(eq(schema.finRecurring.userId, userId));
    await tx.update(schema.moduleState).set({ settings: sql`${schema.moduleState.settings} - 'demoAccountIds'` }).where(and(eq(schema.moduleState.userId, userId), eq(schema.moduleState.moduleKey, "finance")));
  });
}

export async function hasDemoData(userId: string): Promise<boolean> {
  const [r] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(schema.finTransaction).where(and(eq(schema.finTransaction.userId, userId), eq(schema.finTransaction.source, "demo")));
  return (r?.n ?? 0) > 0;
}

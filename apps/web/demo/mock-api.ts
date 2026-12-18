/**
 * In-browser stand-in for the API, used only by the hosted demo build.
 * It answers /api/* fetches from captured sample data and runs the pure
 * domain logic from @life/core (quick-add parsing, statement import) locally.
 * Nothing is saved: a reload resets the demo.
 */
import { formatMoney, todayIn } from "@life/core";
import { handleHabits } from "./mock-habits";
import {
  categoriseByKeyword,
  detectColumns,
  normaliseMerchant,
  parseQuickAdd,
  parseRows,
  type AccountDTO,
  type BudgetLineDTO,
  type CategoryDTO,
  type ChatMessageDTO,
  type GoalDTO,
  type MeDTO,
  type OverviewDTO,
  type RecurringDTO,
  type TransactionDTO,
} from "@life/core/finance";
import accountsJ from "./fixtures/accounts.json";
import budgetsJ from "./fixtures/budgets.json";
import categoriesJ from "./fixtures/categories.json";
import goalsJ from "./fixtures/goals.json";
import meJ from "./fixtures/me.json";
import notificationsJ from "./fixtures/notifications.json";
import overviewJ from "./fixtures/overview.json";
import recurringJ from "./fixtures/recurring.json";
import txJ from "./fixtures/transactions.json";

type Budgets = { cycle: { start: string; end: string; dayIndex: number; days: number }; lines: BudgetLineDTO[]; suggestions: Array<{ categoryId: string; name: string; averageMinor: number }> };
type Rule = { id: string; matchType: "merchant" | "contains"; match: string; categoryId: string; source: "user" | "learned"; hits: number };

const clone = <T,>(v: unknown) => JSON.parse(JSON.stringify(v)) as T;
const me = clone<MeDTO>(meJ);
me.email = "you@example.com";
const overview = clone<OverviewDTO>(overviewJ);
const accounts = clone<AccountDTO[]>(accountsJ);
const categories = clone<CategoryDTO[]>(categoriesJ);
const budgets = clone<Budgets>(budgetsJ);
const goals = clone<GoalDTO[]>(goalsJ);
const recurring = clone<RecurringDTO[]>(recurringJ);
const notifications = clone<unknown[]>(notificationsJ);
let txns = clone<{ items: TransactionDTO[] }>(txJ).items.map((t) => ({ ...t, deleted: false }));
const rules: Rule[] = [];
const conversations: Array<{ id: string; title: string; updatedAt: string; messages: ChatMessageDTO[] }> = [];
const uploads = new Map<string, { fileName: string; grid: string[][] }>();

const TODAY = overview.today;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const catBySlug = (slug: string | null) => (slug ? categories.find((c) => c.slug === slug) : undefined);
const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? null;
const uncategorised = catBySlug("uncategorised");

class Fail extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

// ---------- derived numbers kept roughly in step with edits ----------
function applyMoney(t: TransactionDTO, sign: 1 | -1) {
  const a = accounts.find((x) => x.id === t.accountId);
  if (a) {
    a.balanceMinor += sign * t.amountMinor;
    a.transactionCount += sign;
  }
  if (t.transferGroupId || t.date < overview.cycle.start) return;
  const cat = categories.find((c) => c.id === t.categoryId);
  if (t.amountMinor < 0 && !cat?.excludeFromSpending) {
    overview.cycleSpendMinor += sign * -t.amountMinor;
    if (t.date === TODAY) {
      overview.safeToSpend.spentTodayMinor += sign * -t.amountMinor;
      overview.safeToSpend.safeTodayMinor -= sign * -t.amountMinor;
    }
  } else if (t.amountMinor > 0) overview.cycleIncomeMinor += sign * t.amountMinor;
}
function refreshRecent() {
  overview.recent = txns.filter((t) => !t.deleted).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 10);
  overview.needsReviewCount = txns.filter((t) => !t.deleted && !t.transferGroupId && (!t.categoryId || t.categoryId === uncategorised?.id)).length;
}

function createTxn(b: Partial<TransactionDTO> & { accountId: string; amountMinor: number; date: string; description: string; transferAccountId?: string | null }, source: TransactionDTO["source"]): TransactionDTO[] {
  const base = {
    currency: "INR",
    merchant: b.merchant ?? normaliseMerchant(b.description).name,
    notes: b.notes ?? null,
    tags: [],
    createdAt: new Date().toISOString(),
    source,
    deleted: false,
  };
  const out: TransactionDTO[] = [];
  if (b.transferAccountId) {
    const g = uid();
    out.push({ ...base, id: uid(), accountId: b.accountId, date: b.date, amountMinor: -Math.abs(b.amountMinor), description: b.description, categoryId: catBySlug("transfer")?.id ?? null, categorySource: "keyword", transferGroupId: g });
    out.push({ ...base, id: uid(), accountId: b.transferAccountId, date: b.date, amountMinor: Math.abs(b.amountMinor), description: b.description, categoryId: catBySlug("transfer")?.id ?? null, categorySource: "keyword", transferGroupId: g });
  } else {
    const m = normaliseMerchant(b.merchant || b.description);
    const rule = rules.find((r) => r.match === m.key);
    const kw = catBySlug(categoriseByKeyword(`${b.merchant ?? ""} ${b.description}`))?.id;
    const categoryId = b.categoryId ?? rule?.categoryId ?? kw ?? uncategorised?.id ?? null;
    out.push({ ...base, id: uid(), accountId: b.accountId, date: b.date, amountMinor: b.amountMinor, description: b.description, categoryId, categorySource: b.categoryId ? "user" : rule ? "learned" : "keyword", transferGroupId: null });
  }
  for (const t of out) {
    txns.unshift({ ...t, deleted: false });
    applyMoney(t, 1);
  }
  refreshRecent();
  return out;
}

function quickAdd(text: string) {
  const p = parseQuickAdd(text, TODAY, accounts.map((a) => ({ id: a.id, name: a.name, kind: a.kind, aliases: a.aliases })));
  const learned = rules.find((r) => r.match === normaliseMerchant(p.merchant).key);
  const cat = learned ? categories.find((c) => c.id === learned.categoryId) : catBySlug(p.categorySlug);
  const accountId = p.accountId ?? accounts.find((a) => a.kind === "bank")?.id ?? accounts[0]?.id ?? null;
  return { ...p, accountId, accountName: accounts.find((a) => a.id === accountId)?.name ?? null, categoryId: cat?.id ?? null, categoryName: cat?.name ?? null };
}

function listTxns(q: URLSearchParams) {
  let list = txns.filter((t) => !t.deleted);
  const s = q.get("q")?.toLowerCase().trim();
  if (s) list = list.filter((t) => `${t.description} ${t.merchant ?? ""} ${t.notes ?? ""} ${Math.abs(t.amountMinor) / 100}`.toLowerCase().includes(s));
  if (q.get("accountId")) list = list.filter((t) => t.accountId === q.get("accountId"));
  const c = q.get("categoryId");
  if (c === "none") list = list.filter((t) => !t.transferGroupId && (!t.categoryId || t.categoryId === uncategorised?.id));
  else if (c) list = list.filter((t) => t.categoryId === c);
  if (q.get("direction") === "in") list = list.filter((t) => t.amountMinor > 0);
  if (q.get("direction") === "out") list = list.filter((t) => t.amountMinor < 0);
  list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const totals = {
    inMinor: list.filter((t) => t.amountMinor > 0).reduce((s2, t) => s2 + t.amountMinor, 0),
    outMinor: list.filter((t) => t.amountMinor < 0).reduce((s2, t) => s2 + t.amountMinor, 0),
    count: list.length,
  };
  const limit = Number(q.get("limit") ?? 60);
  const start = Number(q.get("cursor") || 0);
  return { items: list.slice(start, start + limit), nextCursor: start + limit < list.length ? String(start + limit) : null, totals };
}

function chatAnswer(message: string): string {
  const s = overview.safeToSpend;
  const m = (v: number) => formatMoney(Math.round(v / 100) * 100);
  const top = overview.categories.slice(0, 3).map((c) => `${c.name} ${m(c.spentMinor)}`).join(", ");
  const subs = recurring.filter((r) => r.status === "active" && r.amountMinor < 0);
  const lower = message.toLowerCase();
  if (lower.includes("subscription"))
    return `You're tracking **${subs.length} recurring payments**, about **${m(subs.reduce((x, r) => x + Math.abs(r.monthlyMinor), 0))} a month**:\n\n| Payment | Cadence | Amount |\n| --- | --- | --- |\n${subs
      .slice(0, 8)
      .map((r) => `| ${r.merchant} | ${r.cadence} | ${m(Math.abs(r.amountMinor))} |`)
      .join("\n")}`;
  if (lower.includes("compare") || lower.includes("last cycle")) {
    const prev = overview.previousCycleSpendToDateMinor;
    const d = prev ? Math.round(((overview.cycleSpendMinor - prev) / prev) * 100) : 0;
    return `So far this cycle you've spent **${m(overview.cycleSpendMinor)}**, against **${m(prev)}** by the same day last cycle (${d >= 0 ? "+" : ""}${d}%). The biggest categories are ${top}.`;
  }
  if (lower.includes("food")) {
    const food = overview.categories.filter((c) => /food|dining|coffee|grocer/i.test(c.name));
    return `Food this cycle: **${m(food.reduce((x, c) => x + c.spentMinor, 0))}**.\n\n${food.map((c) => `- ${c.name}: ${m(c.spentMinor)}`).join("\n")}`;
  }
  return `You can spend **${m(Math.max(0, s.safeTodayMinor))}** today and stay on track until payday (${s.daysLeft} days away). This cycle you've spent ${m(overview.cycleSpendMinor)}, mostly on ${top}.`;
}

// ---------- router ----------
async function handle(method: string, path: string, q: URLSearchParams, body: unknown): Promise<unknown> {
  const b = (body ?? {}) as Record<string, any>;
  const id = path.split("/")[3];
  const route = `${method} ${path.replace(/\/[0-9a-f-]{36}|\/local-[^/]+/g, "/:id")}`;
  switch (route) {
    case "GET /me":
      return me;
    case "PATCH /settings":
      Object.assign(me.settings, { paydayOfMonth: b.paydayOfMonth ?? me.settings.paydayOfMonth, bufferMinor: b.bufferMinor ?? me.settings.bufferMinor });
      if (b.name) me.name = b.name;
      return { ok: true };
    case "GET /notifications":
      return notifications;
    case "GET /finance/overview":
      return overview;
    case "GET /finance/accounts":
      return accounts.filter((a) => !a.archived);
    case "POST /finance/accounts": {
      const a: AccountDTO = { id: uid(), name: b.name, kind: b.kind, institution: b.institution ?? null, currency: "INR", balanceMinor: ["credit_card", "loan"].includes(b.kind) ? -Math.abs(b.openingBalanceMinor ?? 0) : (b.openingBalanceMinor ?? 0), aliases: b.aliases ?? [], creditLimitMinor: b.creditLimitMinor ?? null, dueDay: b.dueDay ?? null, statementDay: b.statementDay ?? null, last4: b.last4 ?? null, archived: false, transactionCount: 0 };
      accounts.push(a);
      return { id: a.id };
    }
    case "PATCH /finance/accounts/:id": {
      const a = accounts.find((x) => x.id === id);
      if (a) Object.assign(a, b);
      return { ok: true };
    }
    case "GET /finance/categories":
      return categories;
    case "GET /finance/rules":
      return rules;
    case "DELETE /finance/rules/:id":
      rules.splice(rules.findIndex((r) => r.id === id), 1);
      return { ok: true };
    case "GET /finance/transactions":
      return listTxns(q);
    case "POST /finance/transactions":
      return createTxn(b as any, "manual");
    case "PATCH /finance/transactions/:id": {
      const t = txns.find((x) => x.id === id);
      if (!t) throw new Fail(404, "Transaction not found");
      applyMoney(t, -1);
      const { learn, ...patch } = b;
      const catChanged = patch.categoryId !== undefined && patch.categoryId !== t.categoryId;
      Object.assign(t, patch, catChanged ? { categorySource: "user" } : {});
      applyMoney(t, 1);
      let alsoUpdated = 0;
      if (catChanged && learn !== false && t.merchant) {
        const key = normaliseMerchant(t.merchant).key;
        const existing = rules.find((r) => r.match === key);
        if (existing) existing.categoryId = t.categoryId!;
        else rules.push({ id: uid(), matchType: "merchant", match: key, categoryId: t.categoryId!, source: "learned", hits: 0 });
        for (const o of txns) {
          if (o.id !== t.id && !o.deleted && o.categorySource !== "user" && o.merchant && normaliseMerchant(o.merchant).key === key) {
            o.categoryId = t.categoryId;
            o.categorySource = "learned";
            alsoUpdated++;
          }
        }
      }
      refreshRecent();
      return { transaction: t, alsoUpdated };
    }
    case "DELETE /finance/transactions/:id": {
      const t = txns.find((x) => x.id === id);
      if (t && !t.deleted) {
        t.deleted = true;
        applyMoney(t, -1);
      }
      refreshRecent();
      return undefined;
    }
    case "POST /finance/transactions/:id/restore": {
      const t = txns.find((x) => x.id === id);
      if (t && t.deleted) {
        t.deleted = false;
        applyMoney(t, 1);
      }
      refreshRecent();
      return { ok: true };
    }
    case "POST /finance/transactions/bulk-categorise": {
      for (const t of txns) if (b.ids.includes(t.id)) Object.assign(t, { categoryId: b.categoryId, categorySource: "user" });
      refreshRecent();
      return { updated: b.ids.length, alsoUpdated: 0 };
    }
    case "POST /finance/quick-add": {
      const parse = quickAdd(b.text);
      if (b.preview) return { parse, transaction: null };
      if (!parse.amountMinor || !parse.accountId) throw new Fail(422, "Add an amount to save this.");
      const [t] = createTxn({ accountId: parse.accountId, date: parse.date, amountMinor: parse.direction === "income" ? parse.amountMinor : -parse.amountMinor, description: parse.description || parse.merchant, merchant: parse.merchant, categoryId: parse.categoryId }, "quick_add");
      t!.categorySource = parse.categoryId ? "keyword" : null;
      return { parse, transaction: t };
    }
    case "GET /finance/budgets":
      return budgets;
    case "PUT /finance/budgets": {
      const line = budgets.lines.find((l) => l.categoryId === b.categoryId);
      if (line) line.amountMinor = b.amountMinor;
      else {
        const c = categories.find((x) => x.id === b.categoryId);
        const spent = overview.categories.find((x) => x.categoryId === b.categoryId)?.spentMinor ?? 0;
        budgets.lines.push({ id: uid(), categoryId: b.categoryId, name: c?.name ?? "Total spending", icon: c?.icon ?? "gauge", amountMinor: b.amountMinor, spentMinor: b.categoryId ? spent : overview.cycleSpendMinor, expectedToDateMinor: Math.round((b.amountMinor * budgets.cycle.dayIndex) / budgets.cycle.days) });
      }
      return { ok: true };
    }
    case "DELETE /finance/budgets/:id":
      budgets.lines = budgets.lines.filter((l) => l.id !== id);
      return { ok: true };
    case "GET /finance/goals":
      return goals;
    case "POST /finance/goals": {
      const g: GoalDTO = { id: uid(), name: b.name, icon: b.icon ?? "target", targetMinor: b.targetMinor, savedMinor: 0, targetDate: b.targetDate ?? null, monthlyContributionMinor: b.monthlyContributionMinor ?? 0, projectedDate: null, requiredMonthlyMinor: null, archived: false };
      goals.push(g);
      return { id: g.id };
    }
    case "PATCH /finance/goals/:id":
      Object.assign(goals.find((g) => g.id === id) ?? {}, b);
      return { ok: true };
    case "DELETE /finance/goals/:id":
      goals.splice(goals.findIndex((g) => g.id === id), 1);
      return { ok: true };
    case "POST /finance/goals/:id/contributions": {
      const g = goals.find((x) => x.id === id);
      if (g) g.savedMinor += b.amountMinor;
      return { ok: true };
    }
    case "GET /finance/recurring":
      return recurring;
    case "PATCH /finance/recurring/:id": {
      const r = recurring.find((x) => x.id === id);
      if (r) r.status = b.status;
      return r;
    }
    case "POST /finance/import/upload": {
      const form = body as FormData;
      const file = form.get("file") as File;
      const text = await file.text();
      const grid = text
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .map((l) => l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, "").trim()));
      const uploadId = uid();
      uploads.set(uploadId, { fileName: file.name, grid });
      return previewImport(uploadId, String(form.get("accountId") ?? ""));
    }
    case "POST /finance/import/preview":
      return previewImport(b.uploadId, b.accountId, b.mapping);
    case "POST /finance/import/commit": {
      const u = uploads.get(b.uploadId);
      if (!u) throw new Fail(404, "Upload expired");
      const acc = accounts.find((a) => a.id === b.accountId);
      const { rows } = parseRows(u.grid, b.mapping, { isCreditCard: acc?.kind === "credit_card" });
      const existing = new Set(txns.filter((t) => t.accountId === b.accountId && !t.deleted).map((t) => `${t.date}|${t.amountMinor}`));
      let imported = 0;
      let review = 0;
      for (const r of rows) {
        if (existing.has(`${r.date}|${r.amountMinor}`)) continue;
        const m = normaliseMerchant(r.description);
        const [t] = createTxn({ accountId: b.accountId, date: r.date, amountMinor: r.amountMinor, description: r.description, merchant: m.name, categoryId: catBySlug(categoriseByKeyword(r.description))?.id ?? null }, "import");
        if (t && t.categoryId === uncategorised?.id) review++;
        imported++;
      }
      return { imported, duplicates: rows.length - imported, aiCategorised: 0, needsReview: review };
    }
    case "GET /finance/demo":
      return { loaded: true };
    case "POST /finance/demo":
    case "DELETE /finance/demo":
      throw new Fail(400, "Sample data can't be removed in this demo.");
    case "GET /assistant/conversations":
      return conversations.map(({ messages: _m, ...c }) => c);
    case "GET /assistant/conversations/:id":
      return conversations.find((c) => c.id === id)?.messages ?? [];
    case "POST /assistant/chat": {
      let c = conversations.find((x) => x.id === b.conversationId);
      if (!c) {
        c = { id: uid(), title: b.message.slice(0, 48), updatedAt: new Date().toISOString(), messages: [] };
        conversations.unshift(c);
      }
      const now = new Date().toISOString();
      const msgs: ChatMessageDTO[] = [
        { id: uid(), role: "user", content: b.message, createdAt: now },
        { id: uid(), role: "assistant", content: chatAnswer(b.message), createdAt: now },
      ];
      c.messages.push(...msgs);
      await new Promise((r) => setTimeout(r, 700));
      return { conversationId: c.id, messages: msgs };
    }
    case "GET /ai/calls":
      return [];
    default: {
      const habits = handleHabits(method, path, q, body, { today: TODAY, txns: () => txns, fail: (status, message) => new Fail(status, message), uid });
      if (habits !== undefined) return habits;
      throw new Fail(404, `Not available in the demo (${method} ${path})`);
    }
  }
}

function previewImport(uploadId: string, accountId: string, mappingIn?: any) {
  const u = uploads.get(uploadId);
  if (!u) throw new Fail(404, "Upload expired");
  const mapping = mappingIn ?? detectColumns(u.grid);
  const headerRow = mapping?.headerRow ?? 0;
  const base = { uploadId, fileName: u.fileName, headers: u.grid[headerRow] ?? [], sampleRows: u.grid.slice(headerRow + 1, headerRow + 6), mapping };
  if (!mapping) return { ...base, parsedCount: 0, duplicateCount: 0, preview: [] };
  const acc = accounts.find((a) => a.id === accountId);
  const { rows } = parseRows(u.grid, mapping, { isCreditCard: acc?.kind === "credit_card" });
  const existing = new Set(txns.filter((t) => t.accountId === accountId && !t.deleted).map((t) => `${t.date}|${t.amountMinor}`));
  const preview = rows.slice(0, 50).map((r) => {
    const m = normaliseMerchant(r.description);
    return { date: r.date, description: r.description, amountMinor: r.amountMinor, duplicate: existing.has(`${r.date}|${r.amountMinor}`), merchant: m.name, categoryName: catName(catBySlug(categoriseByKeyword(r.description))?.id ?? null) };
  });
  return { ...base, parsedCount: rows.length, duplicateCount: preview.filter((p) => p.duplicate).length, preview };
}

/** Route same-origin /api/* fetches to the in-memory handler. */
export function installMockApi() {
  refreshRecent();
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    if (!url.pathname.startsWith("/api/")) return real(input, init);
    const method = (init?.method ?? "GET").toUpperCase();
    const raw = init?.body;
    const body = raw instanceof FormData ? raw : typeof raw === "string" ? JSON.parse(raw) : undefined;
    await new Promise((r) => setTimeout(r, 60));
    try {
      const data = await handle(method, url.pathname.slice(4), url.searchParams, body);
      return data === undefined ? new Response(null, { status: 204 }) : new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
    } catch (e) {
      const status = e instanceof Fail ? e.status : 500;
      return new Response(JSON.stringify({ error: { code: "demo", message: e instanceof Error ? e.message : "Demo error" } }), { status, headers: { "Content-Type": "application/json" } });
    }
  };
}

export { TODAY, todayIn };

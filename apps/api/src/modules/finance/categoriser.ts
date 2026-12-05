/**
 * Self-learning categorisation, in order of trust:
 *   1. user rules and learned merchant rules (from the user's own corrections)
 *   2. built-in Indian merchant keywords
 *   3. the AI, in batches, for whatever is left
 * Anything still unknown lands in "Uncategorised" and is flagged for review.
 */
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { AIError } from "@life/ai";
import { categoriseByKeyword } from "@life/core/finance";
import { ai } from "../../lib/ai";
import { db, schema, type Executor } from "../../lib/db";
import { listCategories, type CategoryRow } from "./categories";

export type CategorySource = "user" | "rule" | "learned" | "keyword" | "ai";

export interface CategoriseInput {
  description: string;
  merchantKey: string | null;
  merchantName: string | null;
  amountMinor: number;
}

export interface CategoriseOutput {
  categoryId: string | null;
  source: CategorySource | null;
}

export class Categoriser {
  private constructor(
    private readonly userId: string,
    private readonly categories: CategoryRow[],
    private readonly merchantRules: Map<string, { categoryId: string; source: "user" | "learned" }>,
    private readonly containsRules: Array<{ match: string; categoryId: string }>,
  ) {}

  static async forUser(userId: string, exec: Executor = db): Promise<Categoriser> {
    const categories = await listCategories(userId, exec);
    const rules = await exec.select().from(schema.finRule).where(eq(schema.finRule.userId, userId));
    const merchant = new Map<string, { categoryId: string; source: "user" | "learned" }>();
    const contains: Array<{ match: string; categoryId: string }> = [];
    for (const r of rules) {
      if (r.matchType === "merchant") merchant.set(r.match, { categoryId: r.categoryId, source: r.source });
      else contains.push({ match: r.match.toLowerCase(), categoryId: r.categoryId });
    }
    contains.sort((a, b) => b.match.length - a.match.length);
    return new Categoriser(userId, categories, merchant, contains);
  }

  get uncategorisedId(): string | null {
    return this.categories.find((c) => c.slug === "uncategorised")?.id ?? null;
  }

  nameOf(id: string | null): string | null {
    return id ? (this.categories.find((c) => c.id === id)?.name ?? null) : null;
  }

  bySlug(slug: string): CategoryRow | undefined {
    return this.categories.find((c) => c.slug === slug);
  }

  /** Rules and keywords only: instant, no network. */
  categorise(i: CategoriseInput): CategoriseOutput {
    if (i.merchantKey) {
      const r = this.merchantRules.get(i.merchantKey);
      if (r) return { categoryId: r.categoryId, source: r.source === "user" ? "rule" : "learned" };
    }
    const text = `${i.description} ${i.merchantName ?? ""}`.toLowerCase();
    for (const r of this.containsRules) if (text.includes(r.match)) return { categoryId: r.categoryId, source: "rule" };
    const slug = categoriseByKeyword(text);
    if (slug) {
      const cat = this.bySlug(slug);
      // A keyword for an expense category on incoming money is usually a refund.
      if (cat && i.amountMinor > 0 && cat.kind === "expense") return { categoryId: this.bySlug("refund")?.id ?? cat.id, source: "keyword" };
      if (cat) return { categoryId: cat.id, source: "keyword" };
    }
    return { categoryId: null, source: null };
  }

  /** Ask the model about items the rules could not place. Returns index → category. */
  async categoriseWithAI(items: CategoriseInput[]): Promise<Map<number, string>> {
    const out = new Map<number, string>();
    if (!items.length || !ai.configured) return out;
    const usable = this.categories.filter((c) => !c.hidden && c.slug !== "uncategorised");
    const slugs = new Set(usable.map((c) => c.slug ?? c.id));
    const schemaOut = z.object({ results: z.array(z.object({ i: z.number().int(), category: z.string() })) });
    for (let start = 0; start < items.length; start += 40) {
      const chunk = items.slice(start, start + 40);
      try {
        const res = await ai.json(
          "finance.categorise",
          [
            {
              role: "system",
              content:
                "You categorise Indian bank transactions. Pick exactly one category key per item from the list. " +
                "Negative amounts are money out, positive are money in. UPI transfers to a person's name with no other clue are 'transfer' if round and large, else 'uncategorised'. " +
                "If you are unsure, answer 'uncategorised'.\nCategories:\n" +
                usable.map((c) => `${c.slug ?? c.id}: ${c.name} (${c.kind})`).join("\n"),
            },
            {
              role: "user",
              content: `Return {"results":[{"i":number,"category":key}]}.\n` + chunk.map((it, k) => `${k}. ${it.merchantName ?? ""} | ${it.description} | ${(it.amountMinor / 100).toFixed(2)}`).join("\n"),
            },
          ],
          schemaOut,
          { userId: this.userId },
        );
        for (const r of res.results) {
          if (r.i < 0 || r.i >= chunk.length || !slugs.has(r.category) || r.category === "uncategorised") continue;
          const cat = usable.find((c) => (c.slug ?? c.id) === r.category);
          if (cat) out.set(start + r.i, cat.id);
        }
      } catch (err) {
        if (err instanceof AIError) break; // degrade quietly: rules still applied
        throw err;
      }
    }
    return out;
  }
}

/**
 * Remember a correction: next time this merchant appears it gets the same
 * category, and existing machine-assigned rows for it are updated too.
 * Returns how many other transactions were re-categorised.
 */
export async function learnMerchantCategory(userId: string, merchantKey: string, categoryId: string, exec: Executor = db): Promise<number> {
  await exec
    .insert(schema.finRule)
    .values({ userId, matchType: "merchant", match: merchantKey, categoryId, source: "learned" })
    .onConflictDoUpdate({ target: [schema.finRule.userId, schema.finRule.matchType, schema.finRule.match], set: { categoryId, hits: sql`${schema.finRule.hits} + 1` } });
  const updated = await exec
    .update(schema.finTransaction)
    .set({ categoryId, categorySource: "learned", needsReview: false, updatedAt: new Date() })
    .where(
      and(
        eq(schema.finTransaction.userId, userId),
        eq(schema.finTransaction.merchantKey, merchantKey),
        sql`${schema.finTransaction.deletedAt} is null`,
        sql`${schema.finTransaction.transferGroupId} is null`,
        sql`(${schema.finTransaction.categorySource} is null or ${schema.finTransaction.categorySource} in ('keyword','ai','learned'))`,
        sql`${schema.finTransaction.categoryId} is distinct from ${categoryId}`,
      ),
    )
    .returning({ id: schema.finTransaction.id });
  return updated.length;
}

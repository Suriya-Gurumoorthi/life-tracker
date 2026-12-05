import { eq } from "drizzle-orm";
import { MODULES } from "@life/core";
import { db, schema } from "../../lib/db";
import type { ApiModule } from "../types";
import { listAccounts } from "./accounts";
import { seedCategories } from "./categories";
import { listGoals } from "./goals";
import { financeRoutes } from "./routes";
import { financeAssistantContext, financeTools } from "./tools";

export const financeModule: ApiModule = {
  manifest: MODULES.find((m) => m.key === "finance")!,
  routes: financeRoutes,
  tools: financeTools,
  onUserCreated: (userId) => seedCategories(userId),
  assistantContext: financeAssistantContext,
  exportData: async (userId) => {
    const T = schema.finTransaction;
    return {
      accounts: await listAccounts(userId, { includeArchived: true }),
      categories: await db.select().from(schema.finCategory).where(eq(schema.finCategory.userId, userId)),
      transactions: await db.select().from(T).where(eq(T.userId, userId)),
      rules: await db.select().from(schema.finRule).where(eq(schema.finRule.userId, userId)),
      budgets: await db.select().from(schema.finBudget).where(eq(schema.finBudget.userId, userId)),
      goals: await listGoals(userId, true),
      goalContributions: await db.select().from(schema.finGoalContribution).where(eq(schema.finGoalContribution.userId, userId)),
      recurring: await db.select().from(schema.finRecurring).where(eq(schema.finRecurring.userId, userId)),
    };
  },
};

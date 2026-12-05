/**
 * Every AI use in the product is a named task. Tasks pick a model tier and
 * generation settings, so tuning or re-routing one feature is a one-line change
 * here and never a hunt through feature code.
 */
export type ModelTier = "fast" | "smart";

export interface TaskConfig {
  tier: ModelTier;
  temperature: number;
  maxTokens: number;
  description: string;
}

export const AI_TASKS = {
  "finance.quick_add": { tier: "fast", temperature: 0, maxTokens: 400, description: "Parse a one-line expense or income entry" },
  "finance.categorise": { tier: "fast", temperature: 0, maxTokens: 2000, description: "Assign categories to uncategorised transactions" },
  "finance.import_mapping": { tier: "fast", temperature: 0, maxTokens: 400, description: "Map unfamiliar statement columns" },
  "assistant.chat": { tier: "smart", temperature: 0.2, maxTokens: 1200, description: "Answer questions about the user's data using tools" },
  "assistant.title": { tier: "fast", temperature: 0.3, maxTokens: 30, description: "Name a conversation" },
  "finance.money_letter": { tier: "smart", temperature: 0.4, maxTokens: 700, description: "Write the weekly money briefing from computed facts" },
} as const satisfies Record<string, TaskConfig>;

export type AITask = keyof typeof AI_TASKS;

import { AIClient, type AIClientOptions } from "./client";
import { PROVIDER_PRESETS, type ProviderName } from "./presets";
import type { LLMProvider } from "./provider";
import { MockProvider } from "./providers/mock";
import { OpenAICompatibleProvider } from "./providers/openai-compatible";

export * from "./types";
export * from "./errors";
export * from "./provider";
export * from "./presets";
export * from "./tasks";
export * from "./tools";
export * from "./redact";
export { AIClient, type AICallRecord, type CallContext, type ToolRunResult } from "./client";
export { OpenAICompatibleProvider } from "./providers/openai-compatible";
export { MockProvider } from "./providers/mock";

export interface AIEnv {
  AI_PROVIDER?: string;
  AI_API_KEY?: string;
  AI_BASE_URL?: string;
  AI_MODEL_FAST?: string;
  AI_MODEL_SMART?: string;
}

/** Build the provider named in the environment. The one place a vendor is chosen. */
export function createProvider(env: AIEnv): LLMProvider {
  const name = (env.AI_PROVIDER || "atlara").toLowerCase() as ProviderName;
  if (name === "mock") return new MockProvider();
  const preset = PROVIDER_PRESETS[name as keyof typeof PROVIDER_PRESETS];
  if (!preset) throw new Error(`Unknown AI_PROVIDER "${env.AI_PROVIDER}". Use one of: ${Object.keys(PROVIDER_PRESETS).join(", ")}, mock`);
  return new OpenAICompatibleProvider({
    name,
    baseURL: env.AI_BASE_URL || preset.baseURL,
    apiKey: env.AI_API_KEY || undefined,
    supportsJsonMode: preset.supportsJsonMode,
  });
}

export function createAIClient(env: AIEnv, opts: Pick<AIClientOptions, "onCall" | "redact"> = {}): AIClient {
  const name = (env.AI_PROVIDER || "atlara").toLowerCase();
  const preset = PROVIDER_PRESETS[name as keyof typeof PROVIDER_PRESETS];
  return new AIClient({
    provider: createProvider(env),
    models: {
      fast: env.AI_MODEL_FAST || preset?.fastModel || "auto",
      smart: env.AI_MODEL_SMART || preset?.smartModel || "auto",
    },
    ...opts,
  });
}

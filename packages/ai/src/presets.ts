/**
 * Known providers. Switching vendor = changing AI_PROVIDER (and the key).
 * All of these speak the OpenAI chat-completions protocol.
 */
export interface ProviderPreset {
  baseURL: string;
  /** Model used for cheap, high-volume work (parsing, categorising). */
  fastModel: string;
  /** Model used for reasoning-heavy work (assistant chat, letters). */
  smartModel: string;
  supportsJsonMode: boolean;
}

export const PROVIDER_PRESETS = {
  /** https://cloud.atlara.ai/docs: "auto" lets Atlara route to the best model. */
  atlara: { baseURL: "https://api.atlara.ai/v1", fastModel: "auto", smartModel: "auto", supportsJsonMode: true },
  openai: { baseURL: "https://api.openai.com/v1", fastModel: "gpt-5-mini", smartModel: "gpt-5", supportsJsonMode: true },
  gemini: { baseURL: "https://generativelanguage.googleapis.com/v1beta/openai", fastModel: "gemini-2.5-flash", smartModel: "gemini-2.5-pro", supportsJsonMode: true },
  anthropic: { baseURL: "https://api.anthropic.com/v1", fastModel: "claude-haiku-5-5", smartModel: "claude-sonnet-5-5", supportsJsonMode: false },
} satisfies Record<string, ProviderPreset>;

export type ProviderName = keyof typeof PROVIDER_PRESETS | "mock";

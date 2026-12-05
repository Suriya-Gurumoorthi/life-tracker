import type { CompletionRequest, CompletionResult, EmbeddingRequest } from "./types";

/**
 * A model vendor. Add a vendor by subclassing this (or, for any
 * OpenAI-compatible API, by adding a preset in presets.ts). Application code
 * never talks to a provider directly: it goes through AIClient.
 */
export abstract class LLMProvider {
  abstract readonly name: string;

  /** False when credentials are missing; AIClient then fails fast with not_configured. */
  abstract get configured(): boolean;

  abstract complete(req: CompletionRequest): Promise<CompletionResult>;

  async embed(_req: EmbeddingRequest): Promise<number[][]> {
    throw new Error(`${this.name} does not support embeddings`);
  }
}

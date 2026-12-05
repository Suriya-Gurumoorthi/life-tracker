import { LLMProvider } from "../provider";
import { AIError } from "../errors";
import type { CompletionRequest, CompletionResult } from "../types";

/**
 * Stand-in used when no provider is configured, and in tests. By default it
 * reports itself as not configured so callers take their deterministic
 * fallback; tests can pass scripted responses instead.
 */
export class MockProvider extends LLMProvider {
  readonly name = "mock";
  private queue: CompletionResult[];

  constructor(scripted: Array<Partial<CompletionResult>> = []) {
    super();
    this.queue = scripted.map((s) => ({ text: "", toolCalls: [], usage: null, servedModel: "mock", finishReason: "stop", ...s }));
  }

  get configured(): boolean {
    return this.queue.length > 0;
  }

  async complete(_req: CompletionRequest): Promise<CompletionResult> {
    const next = this.queue.shift();
    if (!next) throw new AIError("not_configured", "No AI provider configured");
    return next;
  }
}

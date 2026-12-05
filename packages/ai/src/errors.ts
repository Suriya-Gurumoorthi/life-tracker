export type AIErrorCode =
  | "not_configured"
  | "unauthorized"
  | "rate_limited"
  | "insufficient_credits"
  | "provider_error"
  | "timeout"
  | "invalid_output";

/** The only error type that leaves packages/ai. Callers decide how to degrade. */
export class AIError extends Error {
  constructor(
    readonly code: AIErrorCode,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AIError";
  }

  /** Errors where a deterministic fallback is the right response. */
  get recoverable(): boolean {
    return this.code !== "invalid_output";
  }
}

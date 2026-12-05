import OpenAI from "openai";
import { LLMProvider } from "../provider";
import { AIError } from "../errors";
import type { ChatMessage, CompletionRequest, CompletionResult, EmbeddingRequest } from "../types";

export interface OpenAICompatibleOptions {
  name: string;
  baseURL: string;
  apiKey: string | undefined;
  supportsJsonMode: boolean;
  timeoutMs?: number;
}

/** Any vendor that implements the OpenAI chat-completions API (Atlara, OpenAI, Gemini, Anthropic compat…). */
export class OpenAICompatibleProvider extends LLMProvider {
  readonly name: string;
  private readonly client: OpenAI | null;

  constructor(private readonly opts: OpenAICompatibleOptions) {
    super();
    this.name = opts.name;
    this.client = opts.apiKey
      ? new OpenAI({ apiKey: opts.apiKey, baseURL: opts.baseURL, timeout: opts.timeoutMs ?? 45_000, maxRetries: 2 })
      : null;
  }

  get configured(): boolean {
    return this.client !== null;
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    if (!this.client) throw new AIError("not_configured", `${this.name}: no API key`);
    try {
      const { data, response } = await this.client.chat.completions
        .create(
          {
            model: req.model,
            messages: req.messages.map(toOpenAI),
            temperature: req.temperature,
            max_tokens: req.maxTokens,
            ...(req.json && this.opts.supportsJsonMode ? { response_format: { type: "json_object" as const } } : {}),
            ...(req.tools?.length
              ? { tools: req.tools.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.parameters } })) }
              : {}),
          },
          { signal: req.signal },
        )
        .withResponse();
      const choice = data.choices[0];
      const msg = choice?.message;
      return {
        text: msg?.content ?? "",
        toolCalls: (msg?.tool_calls ?? [])
          .filter((c) => c.type === "function")
          .map((c) => ({ id: c.id, name: (c as { function: { name: string } }).function.name, arguments: (c as { function: { arguments: string } }).function.arguments || "{}" })),
        usage: data.usage ? { inputTokens: data.usage.prompt_tokens, outputTokens: data.usage.completion_tokens } : null,
        servedModel: response.headers.get("x-atlara-served-model") ?? data.model ?? null,
        finishReason: choice?.finish_reason ?? null,
      };
    } catch (err) {
      throw mapError(this.name, err);
    }
  }

  override async embed(req: EmbeddingRequest): Promise<number[][]> {
    if (!this.client) throw new AIError("not_configured", `${this.name}: no API key`);
    try {
      const res = await this.client.embeddings.create({ model: req.model, input: req.input });
      return res.data.map((d) => d.embedding as number[]);
    } catch (err) {
      throw mapError(this.name, err);
    }
  }
}

function toOpenAI(m: ChatMessage): OpenAI.Chat.Completions.ChatCompletionMessageParam {
  switch (m.role) {
    case "tool":
      return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
    case "assistant":
      return {
        role: "assistant",
        content: m.content,
        ...(m.toolCalls?.length
          ? { tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: c.arguments } })) }
          : {}),
      };
    default:
      return { role: m.role, content: m.content };
  }
}

function mapError(provider: string, err: unknown): AIError {
  if (err instanceof AIError) return err;
  if (err instanceof OpenAI.APIError) {
    const s = err.status;
    if (s === 401 || s === 403) return new AIError("unauthorized", `${provider}: ${err.message}`, err);
    if (s === 402) return new AIError("insufficient_credits", `${provider}: out of credits`, err);
    if (s === 429) return new AIError("rate_limited", `${provider}: rate limited`, err);
    return new AIError("provider_error", `${provider}: ${err.message}`, err);
  }
  if (err instanceof Error && /timeout|aborted/i.test(err.message)) return new AIError("timeout", `${provider}: timed out`, err);
  return new AIError("provider_error", `${provider}: ${err instanceof Error ? err.message : String(err)}`, err);
}

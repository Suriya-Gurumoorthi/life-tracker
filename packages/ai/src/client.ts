import type { z } from "zod";
import { AIError } from "./errors";
import type { LLMProvider } from "./provider";
import { redact } from "./redact";
import { AI_TASKS, type AITask, type ModelTier } from "./tasks";
import type { ToolRegistry } from "./tools";
import type { ChatMessage, CompletionResult } from "./types";

export interface AICallRecord {
  task: AITask;
  provider: string;
  model: string;
  servedModel: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  status: "ok" | "error";
  error: string | null;
  preview: string;
  userId: string | null;
}

export interface AIClientOptions {
  provider: LLMProvider;
  models: Record<ModelTier, string>;
  /** Called after every model call (success or failure): used for the audit log and cost tracking. */
  onCall?: (record: AICallRecord) => void | Promise<void>;
  /** Mask personal identifiers in outgoing messages. Default true. */
  redact?: boolean;
}

export interface CallContext {
  userId?: string | null;
  signal?: AbortSignal;
}

export interface ToolRunResult {
  text: string;
  messages: ChatMessage[];
  toolResults: Array<{ name: string; args: unknown; result: unknown }>;
}

/**
 * The single entry point for every AI call in the product.
 *   - text():     free-form completion
 *   - json():     structured output, validated with zod, one repair retry
 *   - runTools(): agent loop that lets the model call registered tools
 * Swapping vendors means constructing this with a different LLMProvider.
 */
export class AIClient {
  constructor(private readonly opts: AIClientOptions) {}

  get configured(): boolean {
    return this.opts.provider.configured;
  }

  get providerName(): string {
    return this.opts.provider.name;
  }

  async text(task: AITask, messages: ChatMessage[], ctx: CallContext = {}): Promise<string> {
    const r = await this.call(task, messages, ctx);
    return r.text.trim();
  }

  async json<T>(task: AITask, messages: ChatMessage[], schema: z.ZodType<T>, ctx: CallContext = {}): Promise<T> {
    const withRule: ChatMessage[] = [
      ...messages,
      { role: "system", content: "Reply with one JSON object only. No prose, no code fences." },
    ];
    let r = await this.call(task, withRule, ctx, { json: true });
    let parsed = safeParse(r.text, schema);
    if (!parsed.ok) {
      r = await this.call(task, [...withRule, { role: "assistant", content: r.text }, { role: "user", content: `That was not valid: ${parsed.error}. Return corrected JSON only.` }], ctx, { json: true });
      parsed = safeParse(r.text, schema);
    }
    if (!parsed.ok) throw new AIError("invalid_output", `Model returned invalid JSON for ${task}: ${parsed.error}`);
    return parsed.value;
  }

  async runTools<C>(task: AITask, messages: ChatMessage[], tools: ToolRegistry<C>, toolCtx: C, ctx: CallContext = {}, maxSteps = 6): Promise<ToolRunResult> {
    const convo = [...messages];
    const toolResults: ToolRunResult["toolResults"] = [];
    const defs = tools.definitions();
    for (let step = 0; step < maxSteps; step++) {
      const r = await this.call(task, convo, ctx, { tools: defs });
      if (!r.toolCalls.length) {
        convo.push({ role: "assistant", content: r.text });
        return { text: r.text.trim(), messages: convo, toolResults };
      }
      convo.push({ role: "assistant", content: r.text || null, toolCalls: r.toolCalls });
      for (const call of r.toolCalls) {
        const tool = tools.get(call.name);
        let result: unknown;
        let args: unknown = {};
        try {
          if (!tool) throw new Error(`Unknown tool ${call.name}`);
          args = tool.schema.parse(JSON.parse(call.arguments || "{}"));
          result = await tool.handler(args, toolCtx);
        } catch (err) {
          result = { error: err instanceof Error ? err.message : String(err) };
        }
        toolResults.push({ name: call.name, args, result });
        convo.push({ role: "tool", toolCallId: call.id, content: JSON.stringify(result).slice(0, 12_000) });
      }
    }
    const final = await this.call(task, [...convo, { role: "system", content: "Answer now with what you have; do not call more tools." }], ctx);
    convo.push({ role: "assistant", content: final.text });
    return { text: final.text.trim(), messages: convo, toolResults };
  }

  private async call(
    task: AITask,
    messages: ChatMessage[],
    ctx: CallContext,
    extra: { json?: boolean; tools?: ReturnType<ToolRegistry["definitions"]> } = {},
  ): Promise<CompletionResult> {
    const cfg = AI_TASKS[task];
    const model = this.opts.models[cfg.tier];
    const outgoing = this.opts.redact === false ? messages : messages.map(redactMessage);
    const started = Date.now();
    const base = { task, provider: this.opts.provider.name, model, userId: ctx.userId ?? null, preview: preview(outgoing) };
    if (!this.opts.provider.configured) throw new AIError("not_configured", "No AI provider configured");
    try {
      const r = await this.opts.provider.complete({ model, messages: outgoing, temperature: cfg.temperature, maxTokens: cfg.maxTokens, json: extra.json, tools: extra.tools, signal: ctx.signal });
      await this.opts.onCall?.({ ...base, servedModel: r.servedModel, inputTokens: r.usage?.inputTokens ?? null, outputTokens: r.usage?.outputTokens ?? null, latencyMs: Date.now() - started, status: "ok", error: null });
      return r;
    } catch (err) {
      const e = err instanceof AIError ? err : new AIError("provider_error", String(err), err);
      await this.opts.onCall?.({ ...base, servedModel: null, inputTokens: null, outputTokens: null, latencyMs: Date.now() - started, status: "error", error: `${e.code}: ${e.message}` });
      throw e;
    }
  }
}

function redactMessage(m: ChatMessage): ChatMessage {
  if (m.role === "assistant") return { ...m, content: m.content === null ? null : redact(m.content) };
  return { ...m, content: redact(m.content) } as ChatMessage;
}

function preview(messages: ChatMessage[]): string {
  const last = [...messages].reverse().find((m) => m.role === "user");
  return (last?.content ?? "").slice(0, 280);
}

function safeParse<T>(text: string, schema: z.ZodType<T>): { ok: true; value: T } | { ok: false; error: string } {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
  const start = cleaned.search(/[[{]/);
  if (start < 0) return { ok: false, error: "no JSON found" };
  try {
    const value = JSON.parse(cleaned.slice(start));
    const r = schema.safeParse(value);
    return r.success ? { ok: true, value: r.data } : { ok: false, error: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "parse error" };
  }
}

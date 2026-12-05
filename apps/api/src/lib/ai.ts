/**
 * The process-wide AI client. Feature code imports `ai` from here and never
 * constructs providers itself; every call is written to the ai_call audit log.
 */
import { createAIClient, type AICallRecord } from "@life/ai";
import { env } from "../env";
import { db, schema } from "./db";

async function audit(r: AICallRecord): Promise<void> {
  try {
    await db.insert(schema.aiCall).values({
      userId: r.userId,
      task: r.task,
      provider: r.provider,
      model: r.model,
      servedModel: r.servedModel,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      latencyMs: r.latencyMs,
      status: r.status,
      error: r.error,
      preview: r.preview,
    });
  } catch (err) {
    console.error("ai audit failed", err);
  }
}

export const ai = createAIClient(env, { onCall: audit });

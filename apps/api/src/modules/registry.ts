/**
 * The list of server modules. To add Habits later: build modules/habits with
 * the same ApiModule shape and add it here. Nothing else in the shell changes.
 */
import { ToolRegistry } from "@life/ai";
import { financeModule } from "./finance";
import type { ApiModule, ToolContext } from "./types";

export const API_MODULES: ApiModule[] = [financeModule];

export async function onUserCreated(userId: string): Promise<void> {
  for (const m of API_MODULES) await m.onUserCreated?.(userId);
}

/** Every module's assistant tools in one registry. */
export function assistantTools(): ToolRegistry<ToolContext> {
  const reg = new ToolRegistry<ToolContext>();
  for (const m of API_MODULES) reg.register(...m.tools);
  return reg;
}

export async function assistantContext(userId: string): Promise<string> {
  const parts = await Promise.all(API_MODULES.map((m) => m.assistantContext?.(userId) ?? Promise.resolve("")));
  return parts.filter(Boolean).join("\n");
}

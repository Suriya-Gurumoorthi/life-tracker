import type { Hono } from "hono";
import type { LifeModuleManifest } from "@life/core";
import type { Tool } from "@life/ai";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
}

export interface AppEnv {
  Variables: { user: SessionUser };
}

/** What every assistant tool handler receives. */
export interface ToolContext {
  userId: string;
}

/**
 * The server half of a life module. The shell mounts its routes at
 * /api/<key>, registers its assistant tools, and calls its hooks. Adding the
 * Habits module later means adding one more entry to modules/registry.ts.
 */
export interface ApiModule {
  manifest: LifeModuleManifest;
  routes: Hono<AppEnv>;
  tools: Array<Tool<any, ToolContext>>;
  /** Seed per-user data (categories, defaults) when an account is created. */
  onUserCreated?: (userId: string) => Promise<void>;
  /** Everything this module stores for the user, for the data export. */
  exportData?: (userId: string) => Promise<Record<string, unknown>>;
  /** A few lines of live context for the assistant's system prompt. */
  assistantContext?: (userId: string) => Promise<string>;
}

import { z } from "zod";
import type { ToolDefinition } from "./types";

/**
 * A tool the assistant can call. Modules register tools; the arguments are
 * validated with zod before the handler runs, so handlers get typed input.
 */
export interface Tool<A = unknown, C = unknown> {
  name: string;
  description: string;
  schema: z.ZodType<A>;
  handler: (args: A, ctx: C) => Promise<unknown>;
}

export function defineTool<S extends z.ZodType, C = unknown>(t: {
  name: string;
  description: string;
  schema: S;
  handler: (args: z.infer<S>, ctx: C) => Promise<unknown>;
}): Tool<z.infer<S>, C> {
  return t as Tool<z.infer<S>, C>;
}

export class ToolRegistry<C = unknown> {
  private readonly tools = new Map<string, Tool<any, C>>();

  register(...tools: Array<Tool<any, C>>): this {
    for (const t of tools) this.tools.set(t.name, t);
    return this;
  }

  get(name: string): Tool<any, C> | undefined {
    return this.tools.get(name);
  }

  get size(): number {
    return this.tools.size;
  }

  definitions(): ToolDefinition[] {
    return [...this.tools.values()].map((t) => {
      const schema = z.toJSONSchema(t.schema, { target: "draft-7" }) as Record<string, unknown>;
      delete schema.$schema;
      return { name: t.name, description: t.description, parameters: schema };
    });
  }
}

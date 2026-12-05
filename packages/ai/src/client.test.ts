import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AIClient, AIError, MockProvider, ToolRegistry, defineTool, redact } from "./index";

const models = { fast: "m-fast", smart: "m-smart" };

describe("AIClient", () => {
  it("fails with not_configured when no provider", async () => {
    const c = new AIClient({ provider: new MockProvider(), models });
    await expect(c.text("assistant.title", [{ role: "user", content: "hi" }])).rejects.toMatchObject({ code: "not_configured" });
  });

  it("parses and repairs JSON", async () => {
    const c = new AIClient({ provider: new MockProvider([{ text: "not json" }, { text: '{"a": 1}' }]), models });
    const r = await c.json("finance.quick_add", [{ role: "user", content: "x" }], z.object({ a: z.number() }));
    expect(r).toEqual({ a: 1 });
  });

  it("runs a tool loop and records calls", async () => {
    const calls: string[] = [];
    const c = new AIClient({
      provider: new MockProvider([
        { toolCalls: [{ id: "1", name: "add", arguments: '{"x":2,"y":3}' }] },
        { text: "The answer is 5" },
      ]),
      models,
      onCall: (r) => void calls.push(`${r.task}:${r.model}:${r.status}`),
    });
    const tools = new ToolRegistry().register(defineTool({ name: "add", description: "add", schema: z.object({ x: z.number(), y: z.number() }), handler: async ({ x, y }) => ({ sum: x + y }) }));
    const r = await c.runTools("assistant.chat", [{ role: "user", content: "2+3?" }], tools, {});
    expect(r.text).toBe("The answer is 5");
    expect(r.toolResults[0]).toMatchObject({ name: "add", result: { sum: 5 } });
    expect(calls).toEqual(["assistant.chat:m-smart:ok", "assistant.chat:m-smart:ok"]);
    expect(tools.definitions()[0]!.parameters).toMatchObject({ type: "object" });
  });

  it("throws AIError types", () => {
    expect(new AIError("rate_limited", "x").recoverable).toBe(true);
  });
});

describe("redact", () => {
  it("masks identifiers", () => {
    const s = redact("UPI/412345678901/rahul.s@oksbi card 4111XXXXXXXX1234 call 9876543210 mail a@b.com");
    expect(s).not.toContain("412345678901");
    expect(s).not.toContain("rahul.s");
    expect(s).toContain("[card …1234]");
    expect(s).toContain("[phone]");
    expect(s).toContain("[email]");
  });
});

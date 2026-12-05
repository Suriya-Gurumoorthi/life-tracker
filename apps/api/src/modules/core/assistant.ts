/**
 * The assistant. Module-agnostic: it gets its tools and context from the
 * registry, so when Habits or Health arrive it can answer about them too.
 */
import { and, asc, desc, eq } from "drizzle-orm";
import { AIError, type ChatMessage } from "@life/ai";
import { formatMoney } from "@life/core";
import type { ChatMessageDTO } from "@life/core/finance";
import { ai } from "../../lib/ai";
import { db, schema } from "../../lib/db";
import { notFound } from "../../lib/http";
import { getOverview } from "../finance/overview";
import { assistantContext, assistantTools } from "../registry";

const SYSTEM = `You are the assistant inside Life Tracker, a personal finance and life app for users in India.
Rules:
- Use the tools to get numbers. Never guess or invent figures; if a tool has no data, say so.
- Amounts are Indian rupees. Write them like ₹12,400 with Indian digit grouping.
- Be brief: lead with the answer in one or two sentences, then at most a short list or a small markdown table.
- When the user asks for advice, base it on their data and say what to do next in one line.
- You can read data but cannot change it yet. If asked to change something, explain where in the app to do it.`;

function toDTO(m: typeof schema.chatMessage.$inferSelect): ChatMessageDTO {
  return { id: m.id, role: m.role, content: m.content, blocks: (m.blocks ?? undefined) as ChatMessageDTO["blocks"], createdAt: m.createdAt.toISOString() };
}

export async function listConversations(userId: string) {
  const rows = await db.select().from(schema.conversation).where(eq(schema.conversation.userId, userId)).orderBy(desc(schema.conversation.updatedAt)).limit(50);
  return rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updatedAt.toISOString() }));
}

export async function getMessages(userId: string, conversationId: string): Promise<ChatMessageDTO[]> {
  const [conv] = await db.select().from(schema.conversation).where(and(eq(schema.conversation.userId, userId), eq(schema.conversation.id, conversationId)));
  if (!conv) throw notFound("Conversation");
  const rows = await db.select().from(schema.chatMessage).where(eq(schema.chatMessage.conversationId, conversationId)).orderBy(asc(schema.chatMessage.createdAt));
  return rows.map(toDTO);
}

/** Without a model we still answer something useful from the numbers. */
async function offlineAnswer(userId: string, reason: string): Promise<string> {
  const o = await getOverview(userId);
  const s = o.safeToSpend;
  const top = o.categories.slice(0, 3).map((c) => `${c.name} ${formatMoney(Math.round(c.spentMinor / 100) * 100)}`).join(", ");
  return [
    reason,
    "",
    `Here is where you stand: you can spend **${formatMoney(Math.max(0, s.safeTodayMinor))}** today and stay on track until payday on ${new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long" }).format(new Date(`${o.cycle.end}T12:00:00`))} (${s.daysLeft} days).`,
    `This cycle you have spent ${formatMoney(Math.round(o.cycleSpendMinor / 100) * 100)}${top ? `, mostly on ${top}` : ""}.`,
  ].join("\n");
}

export async function chat(userId: string, message: string, conversationId?: string): Promise<{ conversationId: string; messages: ChatMessageDTO[] }> {
  let convId = conversationId;
  if (convId) {
    const [conv] = await db.select().from(schema.conversation).where(and(eq(schema.conversation.userId, userId), eq(schema.conversation.id, convId)));
    if (!conv) throw notFound("Conversation");
  } else {
    const [conv] = await db.insert(schema.conversation).values({ userId, title: message.slice(0, 60) }).returning();
    convId = conv!.id;
  }
  const history = await db.select().from(schema.chatMessage).where(eq(schema.chatMessage.conversationId, convId)).orderBy(desc(schema.chatMessage.createdAt)).limit(16);
  const [userMsg] = await db.insert(schema.chatMessage).values({ conversationId: convId, userId, role: "user", content: message }).returning();

  let answer: string;
  if (!ai.configured) {
    answer = await offlineAnswer(userId, "The AI assistant is not connected yet, so I can't answer free-form questions. An admin can add an AI key in the server settings.");
  } else {
    try {
      const context = await assistantContext(userId);
      const msgs: ChatMessage[] = [
        { role: "system", content: `${SYSTEM}\n\n${context}` },
        ...history.reverse().map((h) => ({ role: h.role, content: h.content }) as ChatMessage),
        { role: "user", content: message },
      ];
      const r = await ai.runTools("assistant.chat", msgs, assistantTools(), { userId }, { userId });
      answer = r.text || "I couldn't find an answer to that.";
    } catch (err) {
      if (!(err instanceof AIError)) throw err;
      answer = await offlineAnswer(userId, err.code === "rate_limited" ? "The AI service is busy right now. Try again in a minute." : "I couldn't reach the AI service just now.");
    }
  }
  const [botMsg] = await db.insert(schema.chatMessage).values({ conversationId: convId, userId, role: "assistant", content: answer }).returning();
  await db.update(schema.conversation).set({ updatedAt: new Date() }).where(eq(schema.conversation.id, convId));
  return { conversationId: convId, messages: [toDTO(userMsg!), toDTO(botMsg!)] };
}

export async function deleteConversation(userId: string, id: string): Promise<void> {
  await db.delete(schema.conversation).where(and(eq(schema.conversation.userId, userId), eq(schema.conversation.id, id)));
}

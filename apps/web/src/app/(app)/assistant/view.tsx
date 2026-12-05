"use client";
import type { ChatMessageDTO } from "@life/core/finance";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Info, MessageSquarePlus, Sparkles } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { useShell } from "@/components/shell/shell-context";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import { money } from "@/lib/format";
import { keys, useConversation, useConversations, useSendChat } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function AssistantView() {
  const t = useTranslations("assistant");
  const { me } = useShell();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState<ChatMessageDTO[]>([]);
  const [input, setInput] = React.useState("");
  const { data: conversations = [] } = useConversations();
  const { data: stored = [] } = useConversation(conversationId);
  const send = useSendChat();
  const endRef = React.useRef<HTMLDivElement>(null);
  const taRef = React.useRef<HTMLTextAreaElement>(null);
  const sentInitial = React.useRef(false);

  const messages = [...stored, ...pending];

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, send.isPending]);

  const ask = React.useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || send.isPending) return;
      setInput("");
      setPending([{ id: `local-${Date.now()}`, role: "user", content: message, createdAt: new Date().toISOString() }]);
      try {
        const r = await send.mutateAsync({ message, conversationId: conversationId ?? undefined });
        qc.setQueryData(keys.conversation(r.conversationId), (old: ChatMessageDTO[] | undefined) => [...(old ?? []), ...r.messages]);
        setConversationId(r.conversationId);
        await qc.invalidateQueries({ queryKey: keys.conversation(r.conversationId) });
      } catch (e) {
        toast.error(errorMessage(e));
        setInput(message);
      } finally {
        setPending([]);
      }
    },
    [conversationId, qc, send],
  );

  React.useEffect(() => {
    const q = params.get("q");
    if (q && !sentInitial.current) {
      sentInitial.current = true;
      void ask(q);
    }
  }, [params, ask]);

  const suggestions = (["s1", "s2", "s3", "s4"] as const).map((k) => t(`suggestions.${k}`));

  return (
    <div className="flex h-[calc(100svh-56px-60px-env(safe-area-inset-bottom))] md:h-[calc(100svh-56px)]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border lg:flex">
        <div className="p-3">
          <Button variant="secondary" className="w-full justify-start" onClick={() => setConversationId(null)}>
            <MessageSquarePlus />
            {t("new")}
          </Button>
        </div>
        <p className="px-5 pb-1 pt-2 text-[11.5px] font-medium uppercase tracking-[0.06em] text-text-3">{t("history")}</p>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
          {conversations.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setConversationId(c.id)}
              className={cn("block w-full truncate rounded-md px-2.5 py-1.5 text-left text-[13px] text-text-2 hover:bg-surface-2 hover:text-text", c.id === conversationId && "bg-surface-2 font-medium text-text")}
            >
              {c.title}
            </button>
          ))}
        </nav>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[720px] px-4 py-6 sm:px-6">
            {!me.ai.configured && (
              <div className="mb-6 flex gap-3 rounded-xl border border-border bg-surface-2/60 p-3.5 text-[13px] text-text-2">
                <Info className="mt-0.5 size-4 shrink-0 text-text-3" />
                {t("notConfigured")}
              </div>
            )}

            {messages.length === 0 ? (
              <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-money-soft text-money-strong">
                  <Sparkles className="size-6" />
                </span>
                <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.025em]">{t("intro")}</h1>
                <p className="mt-1.5 text-[14px] text-text-2">{t("introBody")}</p>
                <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => void ask(s)} className="rounded-xl border border-border bg-surface p-3.5 text-left text-[13.5px] text-text-2 shadow-sm transition-colors hover:border-border-strong hover:text-text">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((m) => (
                  <Message key={m.id} m={m} />
                ))}
                {send.isPending && (
                  <div className="flex items-center gap-3 text-[13px] text-text-3">
                    <span className="grid size-7 place-items-center rounded-lg bg-money-soft text-money-strong">
                      <Sparkles className="size-3.5 animate-pulse" />
                    </span>
                    {t("thinking")}
                  </div>
                )}
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        <div className="border-t border-border bg-canvas px-4 py-3 sm:px-6">
          <form
            className="mx-auto flex max-w-[720px] items-end gap-2 rounded-xl border border-border bg-surface p-2 shadow-sm focus-within:border-money focus-within:ring-3 focus-within:ring-money/15"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
          >
            <textarea
              ref={taRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              rows={1}
              placeholder={t("placeholder")}
              aria-label={t("placeholder")}
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-[14.5px] outline-none placeholder:text-text-3"
            />
            <Button type="submit" variant="accent" size="icon-sm" disabled={!input.trim()} loading={send.isPending} aria-label="Send">
              {!send.isPending && <ArrowUp />}
            </Button>
          </form>
          <p className="mx-auto mt-2 max-w-[720px] text-center text-[11.5px] text-text-3">{t("disclaimer")}</p>
        </div>
      </section>
    </div>
  );
}

function Message({ m }: { m: ChatMessageDTO }) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-text px-4 py-2.5 text-[14.5px] text-surface">{m.content}</p>
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-money-soft text-money-strong">
        <Sparkles className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="prose-chat text-[14.5px] leading-relaxed">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
        </div>
        {m.blocks?.map((b, i) =>
          b.type === "stat" ? (
            <div key={i} className="inline-block rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
              <p className="text-[12px] text-text-3">{b.label}</p>
              <p className="num text-[20px] font-semibold">{money(b.valueMinor)}</p>
            </div>
          ) : b.type === "table" ? (
            <div key={i} className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-[13px]">
                <thead className="bg-surface-2 text-left text-text-2">
                  <tr>
                    {b.columns.map((c) => (
                      <th key={c} className="px-3 py-2 font-medium">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr key={ri} className="border-t border-border">
                      {r.map((v, vi) => (
                        <td key={vi} className="num px-3 py-2">
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}

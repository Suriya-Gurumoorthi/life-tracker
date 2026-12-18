"use client";
/**
 * Data hooks. Every screen reads through these, so cache keys and
 * invalidation live in one place.
 */
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AccountDTO,
  BudgetLineDTO,
  CategoryDTO,
  ChatMessageDTO,
  GoalDTO,
  ImportPreviewDTO,
  MeDTO,
  OverviewDTO,
  QuickAddParse,
  RecurringDTO,
  TransactionDTO,
  TransactionPage,
} from "@life/core/finance";
import type { CheckinRequest, CheckinResult, HabitCreate, HabitDetailDTO, HabitDTO, HabitsTodayDTO, HabitUpdate } from "@life/core/habits";
import { del, get, patch, post, put } from "./api";

export const keys = {
  me: ["me"] as const,
  overview: ["finance", "overview"] as const,
  accounts: ["finance", "accounts"] as const,
  categories: ["finance", "categories"] as const,
  transactions: (f: TxnFilters) => ["finance", "transactions", f] as const,
  budgets: ["finance", "budgets"] as const,
  goals: ["finance", "goals"] as const,
  recurring: ["finance", "recurring"] as const,
  rules: ["finance", "rules"] as const,
  notifications: ["notifications"] as const,
  conversations: ["assistant", "conversations"] as const,
  conversation: (id: string) => ["assistant", "conversation", id] as const,
  aiCalls: ["ai", "calls"] as const,
  demo: ["finance", "demo"] as const,
};

export interface TxnFilters {
  q?: string;
  accountId?: string;
  categoryId?: string;
  from?: string;
  to?: string;
  direction?: "in" | "out";
}

/** After any change to money data, refresh everything derived from it. */
export function useInvalidateFinance() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ["finance"] }), qc.invalidateQueries({ queryKey: keys.notifications })]);
}

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => get<MeDTO>("/me"), staleTime: 60_000 });
export const useOverview = () => useQuery({ queryKey: keys.overview, queryFn: () => get<OverviewDTO>("/finance/overview") });
export const useAccounts = () => useQuery({ queryKey: keys.accounts, queryFn: () => get<AccountDTO[]>("/finance/accounts") });
export const useCategories = () => useQuery({ queryKey: keys.categories, queryFn: () => get<CategoryDTO[]>("/finance/categories"), staleTime: 5 * 60_000 });
export const useBudgets = () =>
  useQuery({ queryKey: keys.budgets, queryFn: () => get<{ cycle: { start: string; end: string; dayIndex: number; days: number }; lines: BudgetLineDTO[]; suggestions: Array<{ categoryId: string; name: string; averageMinor: number }> }>("/finance/budgets") });
export const useGoals = () => useQuery({ queryKey: keys.goals, queryFn: () => get<GoalDTO[]>("/finance/goals") });
export const useRecurring = () => useQuery({ queryKey: keys.recurring, queryFn: () => get<RecurringDTO[]>("/finance/recurring") });
export const useRules = () =>
  useQuery({ queryKey: keys.rules, queryFn: () => get<Array<{ id: string; matchType: "merchant" | "contains"; match: string; categoryId: string; source: "user" | "learned"; hits: number }>>("/finance/rules") });
export const useDemoState = () => useQuery({ queryKey: keys.demo, queryFn: () => get<{ loaded: boolean }>("/finance/demo") });

export interface NotificationItem {
  id: string;
  kind: "bill_due" | "review" | "over_budget" | "habit_due";
  params: Record<string, string | number | boolean>;
  amountMinor: number | null;
  href: string;
}
export const useNotifications = () => useQuery({ queryKey: keys.notifications, queryFn: () => get<NotificationItem[]>("/notifications"), refetchInterval: 5 * 60_000 });

export function useTransactions(filters: TxnFilters) {
  return useInfiniteQuery({
    queryKey: keys.transactions(filters),
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(filters)) if (v) p.set(k, String(v));
      p.set("limit", "60");
      if (pageParam) p.set("cursor", pageParam);
      return get<TransactionPage>(`/finance/transactions?${p}`);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

// ---------- Mutations ----------

export type QuickAddResponse = {
  parse: QuickAddParse & { accountName: string | null; categoryId: string | null; categoryName: string | null };
  transaction: TransactionDTO | null;
};

export function useQuickAdd() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (text: string) => post<QuickAddResponse>("/finance/quick-add", { text }),
    onSuccess: () => invalidate(),
  });
}

export const previewQuickAdd = (text: string) => post<QuickAddResponse>("/finance/quick-add", { text, preview: true });

export function useUpdateTransaction() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Partial<Omit<TransactionDTO, "id">> & { learn?: boolean }) =>
      patch<{ transaction: TransactionDTO; alsoUpdated: number }>(`/finance/transactions/${id}`, body),
    onSuccess: () => invalidate(),
  });
}

export function useCreateTransaction() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (body: { accountId: string; date: string; amountMinor: number; description: string; merchant?: string | null; categoryId?: string | null; notes?: string | null; transferAccountId?: string | null; tags?: string[] }) =>
      post<TransactionDTO[]>("/finance/transactions", body),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteTransaction() {
  const invalidate = useInvalidateFinance();
  return useMutation({ mutationFn: (id: string) => del(`/finance/transactions/${id}`), onSuccess: () => invalidate() });
}

export function useRestoreTransaction() {
  const invalidate = useInvalidateFinance();
  return useMutation({ mutationFn: (id: string) => post(`/finance/transactions/${id}/restore`), onSuccess: () => invalidate() });
}

export function useBulkCategorise() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (b: { ids: string[]; categoryId: string; learn?: boolean }) => post<{ updated: number; alsoUpdated: number }>("/finance/transactions/bulk-categorise", b),
    onSuccess: () => invalidate(),
  });
}

export function useSaveAccount() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: ({ id, ...body }: { id?: string } & Record<string, unknown>) => (id ? patch(`/finance/accounts/${id}`, body) : post("/finance/accounts", body)),
    onSuccess: () => invalidate(),
  });
}

export function useUpsertBudget() {
  const invalidate = useInvalidateFinance();
  return useMutation({ mutationFn: (b: { categoryId: string | null; amountMinor: number }) => put("/finance/budgets", b), onSuccess: () => invalidate() });
}
export function useDeleteBudget() {
  const invalidate = useInvalidateFinance();
  return useMutation({ mutationFn: (id: string) => del(`/finance/budgets/${id}`), onSuccess: () => invalidate() });
}

export function useSaveGoal() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: ({ id, ...body }: { id?: string } & Record<string, unknown>) => (id ? patch(`/finance/goals/${id}`, body) : post("/finance/goals", body)),
    onSuccess: () => invalidate(),
  });
}
export function useDeleteGoal() {
  const invalidate = useInvalidateFinance();
  return useMutation({ mutationFn: (id: string) => del(`/finance/goals/${id}`), onSuccess: () => invalidate() });
}
export function useContribute() {
  const invalidate = useInvalidateFinance();
  return useMutation({ mutationFn: ({ id, ...b }: { id: string; amountMinor: number; date: string; note?: string }) => post(`/finance/goals/${id}/contributions`, b), onSuccess: () => invalidate() });
}

export function useSetRecurringStatus() {
  const invalidate = useInvalidateFinance();
  return useMutation({ mutationFn: ({ id, status }: { id: string; status: "active" | "ignored" | "cancelled" }) => patch<RecurringDTO>(`/finance/recurring/${id}`, { status }), onSuccess: () => invalidate() });
}

export function useImportPreview() {
  return useMutation({
    mutationFn: (b: { uploadId: string; accountId: string; mapping: NonNullable<ImportPreviewDTO["mapping"]> }) => post<ImportPreviewDTO>("/finance/import/preview", b),
  });
}

export function useImportCommit() {
  const invalidate = useInvalidateFinance();
  return useMutation({
    mutationFn: (b: { uploadId: string; accountId: string; mapping: NonNullable<ImportPreviewDTO["mapping"]> }) =>
      post<{ imported: number; duplicates: number; aiCategorised: number; needsReview: number }>("/finance/import/commit", b),
    onSuccess: () => invalidate(),
  });
}

export function useDemoData() {
  const qc = useQueryClient();
  const invalidate = useInvalidateFinance();
  const load = useMutation({ mutationFn: () => post("/finance/demo"), onSuccess: () => invalidate() });
  const remove = useMutation({ mutationFn: () => del("/finance/demo"), onSuccess: async () => { await invalidate(); await qc.invalidateQueries({ queryKey: keys.demo }); } });
  return { load, remove };
}

export function useConversations() {
  return useQuery({ queryKey: keys.conversations, queryFn: () => get<Array<{ id: string; title: string; updatedAt: string }>>("/assistant/conversations") });
}
export function useConversation(id: string | null) {
  return useQuery({ queryKey: keys.conversation(id ?? "none"), queryFn: () => get<ChatMessageDTO[]>(`/assistant/conversations/${id}`), enabled: Boolean(id) });
}
export function useSendChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { message: string; conversationId?: string }) => post<{ conversationId: string; messages: ChatMessageDTO[] }>("/assistant/chat", b),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.conversations }),
  });
}

export function useAiCalls() {
  return useQuery({
    queryKey: keys.aiCalls,
    queryFn: () => get<Array<{ id: string; task: string; provider: string; model: string; servedModel: string | null; status: string; latencyMs: number | null; inputTokens: number | null; outputTokens: number | null; preview: string | null; createdAt: string }>>("/ai/calls"),
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { name?: string; paydayOfMonth?: number; bufferMinor?: number }) => patch("/settings", b),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: keys.me });
      await qc.invalidateQueries({ queryKey: ["finance"] });
    },
  });
}

/** id → category / account maps, for rendering lists. */
export function useLookups() {
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  return {
    categories,
    accounts,
    category: new Map(categories.map((c) => [c.id, c])),
    account: new Map(accounts.map((a) => [a.id, a])),
  };
}

// ── Habits ────────────────────────────────────────────────────────────────

export const habitKeys = {
  all: ["habits"] as const,
  list: (archived: boolean) => ["habits", "list", archived] as const,
  detail: (id: string) => ["habits", "detail", id] as const,
};

/** After any habit change, refresh lists, details and the reminder bell. */
export function useInvalidateHabits() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: habitKeys.all }), qc.invalidateQueries({ queryKey: keys.notifications })]);
}

export const useHabits = (archived = false) => useQuery({ queryKey: habitKeys.list(archived), queryFn: () => get<HabitsTodayDTO>(`/habits${archived ? "?archived=1" : ""}`) });
export const useHabit = (id: string) => useQuery({ queryKey: habitKeys.detail(id), queryFn: () => get<HabitDetailDTO>(`/habits/${id}`) });

/**
 * One-tap check-in. Updates the list optimistically so ticks feel instant,
 * then reconciles with the server's answer.
 */
export function useCheckin() {
  const qc = useQueryClient();
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & CheckinRequest) => post<CheckinResult>(`/habits/${id}/checkin`, body),
    onSuccess: (res) => {
      qc.setQueriesData<HabitsTodayDTO>({ queryKey: ["habits", "list"] }, (old) => {
        if (!old) return old;
        const habits = old.habits.map((h) => (h.id === res.habit.id ? res.habit : h));
        const live = habits.filter((h) => !h.archived && !h.paused && h.today.dueToday);
        return { ...old, habits, summary: { due: live.length, done: live.filter((h) => h.today.state === "done").length } };
      });
      return invalidate();
    },
  });
}

export function useSaveHabit() {
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: ({ id, ...body }: { id?: string } & (HabitCreate | HabitUpdate)) => (id ? patch<HabitDTO>(`/habits/${id}`, body) : post<HabitDTO>("/habits", body)),
    onSuccess: () => invalidate(),
  });
}

export function useHabitAction() {
  const invalidate = useInvalidateHabits();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "pause" | "resume" | "delete" }) => (action === "delete" ? del(`/habits/${id}`) : post<HabitDTO>(`/habits/${id}/${action}`)),
    onSuccess: () => invalidate(),
  });
}

export function useReorderHabits() {
  const invalidate = useInvalidateHabits();
  return useMutation({ mutationFn: (ids: string[]) => put("/habits/reorder", { ids }), onSuccess: () => invalidate() });
}

export function useHabitDemo() {
  const invalidate = useInvalidateHabits();
  return useMutation({ mutationFn: (load: boolean) => (load ? post("/habits/demo") : del("/habits/demo")), onSuccess: () => invalidate() });
}

# Architecture

## Principles

1. **One app, many life areas.** Finance is the first *module*. Habits, medicines and health are later modules. The shell (navigation, Today, assistant, notifications, timeline) reads module manifests and never hard-codes a module.
2. **Domain logic is pure and shared.** Anything that can be a pure function lives in `packages/core`: money, pay cycles, the quick-add parser, merchant normalisation, recurring detection, statement parsing, safe-to-spend. It is unit-tested and used by both API and web.
3. **One door for AI.** Every model call goes through `AIClient` in `packages/ai`. No feature code imports a vendor SDK.
4. **AI is an enhancer, never a dependency.** Every AI feature has a deterministic fallback, so the app is fully usable with no key.
5. **Money is integers.** Amounts are stored and computed in minor units (paise). Formatting happens only at the edge (`formatMoney`, `<Amount>`).

## Request flow

```
Browser ──> Next.js (apps/web) ──/api/* rewrite──> Hono (apps/api) ──> Postgres
                                                     │
                                                     └──> AIClient (packages/ai) ──> Atlara / OpenAI / Gemini / Anthropic
```

The web app calls `/api/...` on its own origin, and a catch-all route handler (`app/api/[...path]/route.ts`) forwards them to the API, adding an optional upstream token. Auth cookies are first-party and there is no CORS. Signed-in pages are guarded once, in the server layout `app/(app)/layout.tsx`. It reads `/api/me` with the request cookie and redirects to sign-in or onboarding.

## Modules

`packages/core/src/modules.ts` defines `LifeModuleManifest`: key, status, accent colour, navigation, event kinds, assistant tools and reminder types. The web sidebar, command palette, Today cards and the "coming soon" pages are all generated from `MODULES`.

On the API side, `apps/api/src/modules/registry.ts` lists `ApiModule`s:

| Field | Purpose |
| --- | --- |
| `routes` | Hono router mounted at `/api/<key>` |
| `tools` | Assistant tools (zod-typed) the module contributes |
| `assistantContext(userId)` | A short text snapshot for the assistant's system prompt |
| `onUserCreated(userId)` | Seeding (for finance: default categories) |
| `exportData(userId)` | The module's part of the user's data export |

**Adding a module** (Habits was added this way; use `modules/habits` as the second example after finance):

1. Flip its manifest to `active` and add navigation.
2. Add tables in `packages/db/src/schema/habits.ts`, then run `pnpm db:generate`.
3. Create `apps/api/src/modules/habits/` with routes, tools and context, and register it.
4. Add pages under `apps/web/src/app/(app)/habits/` and message keys in `messages/en.json`.

Shared, cross-module tables already exist: `life_event` (an append-only timeline with before/after snapshots for undo and audit), `reminder`, `module_state`, `conversation`/`chat_message`, `ai_call` and `ai_action`.

## Finance data model

- `fin_account`: bank, credit card, cash, wallet, loan, investment or asset. Balance = opening balance + the sum of its transactions. Cards and loans carry negative balances (money owed).
- `fin_transaction`: signed amount for its account (negative = money out). Soft-deleted (`deleted_at`) so undo works. Each row has `category_source` (user, rule, learned, keyword, ai) and `needs_review`.
- **Transfers** are two linked rows sharing `transfer_group_id`, one per account. They are excluded from spending and income. *Decision:* this is a single-entry ledger with paired transfers. It is simple, fast and enough for personal finance. Full double-entry postings can be added later behind the same API if needed (e.g. for split transactions or investment lots).
- `fin_category`: seeded per user from `CATEGORY_PRESETS` (Indian defaults such as food delivery, cabs and autos, EMI, family support). `fin_rule` stores user and learned merchant→category rules.
- `fin_recurring`: detected bills and subscriptions with status suggested, active, ignored or cancelled.
- `fin_budget`: per category, or overall when `category_id` is null, per pay cycle. `fin_goal` and `fin_goal_contribution` hold goals.
- `fin_import_upload` and `fin_import_batch`: staged statement rows for preview, plus the import history.

### Categorisation pipeline

`Categoriser` (in `apps/api/src/modules/finance/categoriser.ts`) tries these in order, and the first match wins:

1. The user's exact merchant rules, including rules learned from corrections.
2. The user's "contains" rules.
3. The Indian keyword map in `packages/core` (Swiggy, Zomato, Ola, BESCOM, Zerodha and so on).
4. AI, in batches during import when configured.
5. Otherwise the row is marked `needs_review` and shown in the "Needs category" filter.

When a user corrects a category, a learned rule is saved. All machine-categorised rows for that merchant are updated too; rows the user set are left alone.

### Safe to spend

```
available = liquid balances (bank + cash + wallet)
          − bills and subscriptions due before payday
          − credit card outstanding
          − goal monthly set-asides
          − buffer
daily     = floor(available / days left in the pay cycle)
today     = daily − already spent today
```

The status is `healthy`, `tight` or `over`. The implementation is in `packages/core/src/finance/safe-to-spend.ts`, with tests.

## AI layer (`packages/ai`)

```
AIClient            text() · json(schema) · runTools(tools)   ← the only thing features use
  ├─ AI_TASKS       task registry: name → tier (fast | smart), temperature, max tokens
  ├─ redact()       strips account/card/phone numbers, emails, PAN, Aadhaar before sending
  ├─ onCall hook    every call is written to ai_call (task, model, served model, latency, tokens, status)
  └─ LLMProvider    abstract provider
       ├─ OpenAICompatibleProvider   Atlara, OpenAI, Gemini (OpenAI-compat endpoint), Anthropic (compat)
       └─ MockProvider               tests
```

- **Switch provider:** set `AI_PROVIDER=gemini` (or `openai`, `anthropic`) and `AI_API_KEY`. The preset table is in `packages/ai/src/presets.ts`. You can override `AI_BASE_URL`, `AI_MODEL_FAST` and `AI_MODEL_SMART`.
- **Add a vendor with a non-OpenAI protocol:** implement `LLMProvider` (`chat()` returning text and tool calls) and register it in `createProvider()`. Nothing else changes.
- **Add an AI feature:** add a task to `AI_TASKS`, then call `ai.json("your.task", messages, zodSchema)`. `json()` validates the output against the schema and retries once with a repair prompt.
- **Assistant tools:** each module exports `defineTool({ name, description, input: zodSchema, run })`. `runTools` runs the tool loop, and the JSON schema sent to the model is generated from the zod schema.

| Feature | With AI | Without AI |
| --- | --- | --- |
| Quick add | Rules parse live; AI refines on save | Rules parser |
| Import categories | Unmatched rows batched to AI | Rules + keywords, rest flagged for review |
| Assistant | Tool-calling chat over your data | Built-in summary answer |

## Web app

- **Design system:** the tokens in `globals.css` (canvas, surface, text tiers, one accent per module: money green, habit orange, meds violet, health blue) cover light and dark. Primitives are in `components/ui/*`, built on Radix for accessibility. All money goes through `<Amount>`, which uses tabular figures, Indian grouping, a true minus sign, and green only for money coming in.
- **Data:** every request goes through `lib/api.ts`. Every query and mutation lives in `lib/queries.ts`, so cache keys and invalidation are in one place. Any finance mutation invalidates `["finance"]`.
- **Shell:** `components/shell/app-shell.tsx` holds the sidebar, top bar, mobile tab bar with a centre Add button, quick add, the transaction sheet and the ⌘K palette. Shortcuts: `N` adds a transaction, `⌘K`/`Ctrl+K` opens the palette.
- **i18n:** next-intl with cookie-based locale and no locale in URLs. Strings live in `apps/web/messages/en.json`. Adding Tamil or Hindi means adding `ta.json` or `hi.json` and listing the locale in `src/i18n/request.ts`. The API returns notification *kinds and parameters*, never text.

## Habits data model

- `habit`: one row per habit. `kind` is `check` (done / not done) or `count` (a number toward a daily `target`). `schedule_type` is `daily`, `days` (ISO weekdays 1 to 7 in `days`) or `weekly` (`times_per_week`). `auto_source = 'no_spend'` marks a habit that ticks itself.
- `habit_checkin`: one row per habit per local calendar date (unique), `status` `done` or `skipped` (a rest day). Dates are the user's local date, never timestamps, so "today" is unambiguous across time zones.
- `habit_pause`: ranges in which days are never counted as missed (`to_date` null = still paused).

The rules live in `packages/core/src/habits` as pure functions with tests, and are shared by the API and the hosted demo:

- A day is `done`, `partial` (a count short of target), `skipped`, `missed`, `pending` (today, still open), `off` (not scheduled), `paused`, `future` or `before` the habit started.
- Day-based streaks: done extends, a missed day or a short count in the past resets, while rest days, pauses, unscheduled days and an unfinished today never break it. Weekly habits count consecutive weeks (Mon to Sun) that met the target; the week in progress never breaks the run.
- The No-spend day habit is derived, not stored: every day since the first transaction with no spending (the same definition as the rest of the app) is done.
- Check-ins that complete a day go on the timeline with the previous state, which powers the Undo toast.

## Not in this MVP (by design)

- Bank sync via Account Aggregator, and SMS parsing (needs a mobile app). Import and quick add cover data entry for now.
- pgvector or semantic search. The docker image ships pgvector so it can be turned on later.
- Background jobs. Recurring detection refreshes on read, which is cheap at personal scale.
- Multi-currency conversion. Accounts store a currency, but everything is computed in INR today.

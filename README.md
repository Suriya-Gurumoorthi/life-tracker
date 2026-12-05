# Life Tracker

One calm place for your whole life. Money comes first. Habits, medicines and health plug into the same shell later.

**Phase 1 (this MVP): an India-first personal finance tracker.**

- **Safe to spend today.** Your money minus bills due before payday, card dues, goal set-asides and your buffer, divided by the days left until payday.
- **Plain-language quick add.** Type `450 swiggy dinner yesterday`, see it understood live, press Enter. Undo from the toast.
- **Pay-cycle months.** Budgets, pace and insights run payday to payday, not calendar month.
- **Self-learning categories.** Fix one Swiggy row and every machine-categorised Swiggy row follows; the app remembers the rule.
- **Statement import.** CSV or Excel from any Indian bank or card, with automatic column detection (DD/MM dates, Dr/Cr, debit/credit columns) and duplicate protection on re-upload.
- **Bills and subscriptions.** Detected from your transactions (weekly, monthly, quarterly, yearly), with price-change flags.
- **Budgets, goals, accounts and net worth.** Bank, cards, cash, wallets, loans and investments (manual).
- **Assistant.** Ask about your money; it answers from your own data through typed tools. Without an AI key it falls back to built-in summaries.
- **Polish.** ⌘K command palette, light and dark themes, mobile tab bar, PWA manifest, i18n-ready (English ships), JSON/CSV export, sample data.

## Stack

| Layer | Choice |
| --- | --- |
| Monorepo | pnpm workspaces + Turborepo, TypeScript (strict) |
| Web | Next.js 16 (App Router), React 19, Tailwind CSS v4, Radix UI, TanStack Query, next-intl, cmdk, sonner |
| API | Hono on Node 22, zod validation, Better Auth (email + Google) |
| Database | PostgreSQL + Drizzle ORM (SQL migrations in `packages/db/migrations`) |
| AI | `packages/ai`: one client for every AI call. Atlara by default; OpenAI, Gemini or Anthropic by changing one env var |

```
apps/
  web/        Next.js app (UI only; talks to the API through /api)
  api/        Hono API: auth, modules (core + finance), AI audit
packages/
  core/       Pure domain logic + shared types/schemas (money, dates, pay cycles,
              quick-add parser, categoriser rules, recurring detection, import parsing)
  db/         Drizzle schema, migrations, client
  ai/         Provider abstraction, task registry, tool calling, redaction
docs/
  ARCHITECTURE.md
```

## Run it locally

Prerequisites: Node 22+, pnpm 10+, Docker (or any PostgreSQL 16+).

```bash
pnpm install
cp .env.example .env            # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
pnpm db:up                      # Postgres in Docker on :5432
pnpm db:migrate                 # create tables
pnpm dev                        # API on :4000, web on :3000
```

Open http://localhost:3000, create an account and pick **Explore with sample data** to get three months of realistic data.

### Turning on AI

Put your key in `.env`:

```bash
AI_PROVIDER=atlara              # or openai | gemini | anthropic
AI_API_KEY=...
```

Restart the API. Without a key, everything still works: quick add uses the rules parser, categorisation uses rules and keywords, and the assistant gives built-in summaries.

### Google sign-in

Create OAuth credentials, add `http://localhost:3000/api/auth/callback/google` as a redirect URI, and set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run API and web in watch mode |
| `pnpm typecheck` | Type-check every package |
| `pnpm test` | Unit tests (core domain logic, AI layer) |
| `pnpm build` | Production build |
| `pnpm db:generate` | Generate a migration after changing `packages/db/src/schema` |
| `pnpm db:migrate` | Apply migrations |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit, how to add a life module, and how to switch AI providers.

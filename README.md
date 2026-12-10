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

## Deploy

```
Browser ──► Cloudflare Worker (Next.js via OpenNext) ──/api/*──► Hugging Face Space (API, private) ──► Neon Postgres
```

The browser only talks to the Worker. Its `/api/*` route (`apps/web/src/app/api/[...path]/route.ts`) forwards to the Space and adds the Space read token, so auth cookies stay first-party and the Space can stay private. Postgres lives on Neon because a free Space's disk is wiped on every restart.

**1. Database (Neon).** Create a project and copy the direct connection string (Connect → turn "Connection pooling" off; migrations need a direct connection). It ends in `?sslmode=require`.

**2. API (Hugging Face Space).** With a *write* token:

```bash
NODE_USE_ENV_PROXY=1 HF_TOKEN=hf_... node scripts/deploy-space.mjs <you>/life-tracker-api --init-secrets
```

This creates a private Docker Space, uploads the API and stores a fresh `BETTER_AUTH_SECRET`. Then in the Space's Settings → Variables and secrets add the secret `DATABASE_URL` (the Neon string) and, optionally, `AI_API_KEY`. Migrations run each time the Space starts. Later deploys: run the same command without `--init-secrets`.

**3. Web (Cloudflare Workers).** Set `API_URL` in `apps/web/wrangler.jsonc` to the URL the script printed (`https://<you>-life-tracker-api.hf.space`), then:

```bash
cd apps/web
npx wrangler login              # or CLOUDFLARE_API_TOKEN with "Edit Cloudflare Workers"
npx wrangler secret put SPACE_TOKEN   # a Hugging Face *read* token
pnpm cf:deploy
```

**4. Link them.** Set the Space's `APP_URL` variable to the Worker URL (`https://life-tracker.<subdomain>.workers.dev` or your domain): rerun the step 2 command with `--app-url <url>`, or edit it in the Space settings. For Google sign-in, add `<APP_URL>/api/auth/callback/google` as a redirect URI and the two Google secrets to the Space.

Free Spaces sleep after 48 hours without traffic; the first request after that takes about a minute while it wakes.

`pnpm cf:preview` (in `apps/web`) runs the Worker locally; put `API_URL=http://localhost:4000` in `apps/web/.dev.vars`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit, how to add a life module, and how to switch AI providers.

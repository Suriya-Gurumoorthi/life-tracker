# Life Tracker

One calm place for your whole life. Money and Habits are live; medicines and health plug into the same shell next.

**Phase 1 (this MVP): an India-first personal finance tracker.**

- **Safe to spend today.** Your money minus bills due before payday, card dues, goal set-asides and your buffer, divided by the days left until payday.
- **Plain-language quick add.** Type `450 swiggy dinner yesterday`, see it understood live, press Enter. Undo from the toast.
- **Pay-cycle months.** Budgets, pace and insights run payday to payday, not calendar month.
- **Self-learning categories.** Fix one Swiggy row and every machine-categorised Swiggy row follows; the app remembers the rule.
- **Statement import.** CSV or Excel from any Indian bank or card, with automatic column detection (DD/MM dates, Dr/Cr, debit/credit columns) and duplicate protection on re-upload.
- **Bills and subscriptions.** Detected from your transactions (weekly, monthly, quarterly, yearly), with price-change flags.
- **Budgets, goals, accounts and net worth.** Bank, cards, cash, wallets, loans and investments (manual).
- **Assistant.** Ask about your money; it answers from your own data through typed tools. Without an AI key it falls back to built-in summaries.
- **Habits.** Daily, certain-weekdays or "N times a week" habits, tracked as done / not done or as a count (6 of 8 glasses). One-tap check-ins with Undo, forgiving streaks (rest days and pauses never break them), a 90-day heatmap per habit, a Today card, quick-add (`water 2`, `meditated`), in-app reminders in the bell, and a No-spend day habit that ticks itself from your transactions. The assistant can answer about them.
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

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials) create an **OAuth client ID** of type *Web application* (configure the consent screen first; while it is in *Testing*, add yourself under *Test users*).
2. Add **Authorized redirect URIs**: `http://localhost:3000/api/auth/callback/google` for local, and `<your Worker URL>/api/auth/callback/google` for production. The host must match `APP_URL` exactly.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on the API (`.env` locally, the Render service in production) and restart it.

The "Continue with Google" button is disabled, with a short note, until both are set (the web app asks the API via `GET /api/auth-config`). A new Google user lands on onboarding; a returning one goes where they were headed. If someone signed up with an email and password and later tries Google with the same email, Better Auth's default account-linking rules may refuse to merge them (the password account's email is unverified); the sign-in screen then asks them to use their password. This path is handled in the UI but has not been exercised against a real Google account.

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
Browser ──► Cloudflare Worker (Next.js via OpenNext) ──/api/*──► Render (API, free) ──► Neon Postgres
```

The browser only talks to the Worker. Its `/api/*` route (`apps/web/src/app/api/[...path]/route.ts`) forwards to the API, so auth cookies stay first-party. Postgres lives on Neon because a free Render service's disk is wiped on every restart and Render's free Postgres expires after 30 days. A free Render service sleeps after 15 minutes idle; the first request afterwards takes about a minute.

Everything below is done in a browser; Render's and Cloudflare's Git integrations do the deploys.

**1. Database (Neon).** In your project: Connect → turn "Connection pooling" off → copy the connection string (it ends in `?sslmode=require`). Migrations need this direct connection.

**2. API (Render), via Blueprint.** Render dashboard → New → Blueprint → pick this repo (`render.yaml`). When asked, enter `DATABASE_URL` (the Neon string); leave `APP_URL` for now (put any `https://` URL) and `AI_API_KEY` optional. `BETTER_AUTH_SECRET` is generated for you. The service builds `deploy/render/Dockerfile`, runs migrations and serves `https://life-tracker-api-<id>.onrender.com`. Later pushes to `main` redeploy on their own.

**3. Web (Cloudflare Workers), via Git integration.** Workers & Pages → Create → Import a repository → this repo, then:

| Setting | Value |
| --- | --- |
| Project name | `life-tracker` (must match `name` in `apps/web/wrangler.jsonc`) |
| Root directory | `/` |
| Build command | `pnpm --filter @life/web cf:build` |
| Deploy command | `cd apps/web && npx opennextjs-cloudflare deploy` |
| Build variable | `NODE_VERSION` = `22` |
| Preview command (Builds → Previews Base, for PR branches) | `cd apps/web && npx wrangler preview` |

After the first deploy, on the Worker: Settings → Variables and Secrets → add text `API_URL` = the Render URL. Deploys keep it (`keep_vars`). (`SPACE_TOKEN` is only needed if you put the API behind a bearer token.)

**4. Link them.** Copy the Worker URL (`https://life-tracker.<subdomain>.workers.dev`) into the Render service's `APP_URL` environment variable. Sign-up uses email and password; Google sign-in stays off until you add `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` to the service and `<APP_URL>/api/auth/callback/google` as the redirect URI.

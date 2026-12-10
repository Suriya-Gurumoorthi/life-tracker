---
title: Life Tracker API
emoji: 📒
colorFrom: indigo
colorTo: green
sdk: docker
app_port: 7860
pinned: false
short_description: API for the Life Tracker web app
---

The Life Tracker API. The web app on Cloudflare proxies `/api/*` here.

Settings → Variables and secrets:

| Name | Kind | Value |
| --- | --- | --- |
| `DATABASE_URL` | secret | Neon direct connection string (pooling off, keep `sslmode=require`) |
| `BETTER_AUTH_SECRET` | secret | long random string |
| `APP_URL` | variable | the web app's public URL |
| `AI_API_KEY` | secret | Atlara key (optional; rules-only without it) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | secret | optional Google sign-in |

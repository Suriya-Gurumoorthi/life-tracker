import { Hono } from "hono";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { auth } from "./auth";
import { googleEnabled } from "./env";
import { HttpError } from "./lib/http";
import { coreRoutes } from "./modules/core/routes";
import { API_MODULES } from "./modules/registry";
import type { AppEnv } from "./modules/types";

export const app = new Hono<AppEnv>();

app.use("*", logger());
app.use("*", secureHeaders());

app.get("/api/health", (c) => c.json({ ok: true }));

// Public: lets the sign-in screens know which login methods this server has configured.
app.get("/api/auth-config", (c) => c.json({ google: googleEnabled }));

// Better Auth owns everything under /api/auth.
app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

// Everything else needs a signed-in user.
app.use("/api/*", async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: { code: "unauthorized", message: "Sign in to continue" } }, 401);
  c.set("user", { id: session.user.id, name: session.user.name, email: session.user.email, image: session.user.image ?? null });
  await next();
});

app.route("/api", coreRoutes);
for (const m of API_MODULES) app.route(`/api/${m.manifest.key}`, m.routes);

app.notFound((c) => c.json({ error: { code: "not_found", message: "No such endpoint" } }, 404));

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: { code: err.code, message: err.message, details: err.details } }, err.status);
  console.error(err);
  return c.json({ error: { code: "internal_error", message: "Something went wrong on our side." } }, 500);
});

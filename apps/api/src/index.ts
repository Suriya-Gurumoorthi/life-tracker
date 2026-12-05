import { serve } from "@hono/node-server";
import { app } from "./app";
import { env } from "./env";
import { ai } from "./lib/ai";

serve({ fetch: app.fetch, port: env.API_PORT }, (info) => {
  console.log(`Life Tracker API on http://localhost:${info.port}  (AI: ${ai.providerName}, ${ai.configured ? "configured" : "not configured"})`);
});

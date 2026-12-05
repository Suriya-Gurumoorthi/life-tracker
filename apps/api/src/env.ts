import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().default("postgres://life:life@localhost:5432/life_tracker"),
  BETTER_AUTH_SECRET: z.string().min(16).default("dev-secret-change-me-dev-secret-change-me"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  API_PORT: z.coerce.number().int().default(4000),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  AI_PROVIDER: z.string().default("atlara"),
  AI_API_KEY: z.string().optional(),
  AI_BASE_URL: z.string().optional(),
  AI_MODEL_FAST: z.string().optional(),
  AI_MODEL_SMART: z.string().optional(),
});

export const env = schema.parse(process.env);

if (env.NODE_ENV === "production" && env.BETTER_AUTH_SECRET.startsWith("dev-secret")) {
  throw new Error("Set BETTER_AUTH_SECRET in production");
}

export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

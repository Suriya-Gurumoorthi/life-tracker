import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { env, googleEnabled } from "./env";
import { db, schema } from "./lib/db";
import { onUserCreated } from "./modules/registry";

export const auth = betterAuth({
  appName: "Life Tracker",
  baseURL: env.APP_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  socialProviders: googleEnabled ? { google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET! } } : {},
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24, cookieCache: { enabled: true, maxAge: 300 } },
  rateLimit: { enabled: env.NODE_ENV === "production", window: 60, max: 100 },
  // Behind the web app's /api proxy the real client IP arrives as x-client-ip.
  advanced: { ipAddress: { ipAddressHeaders: ["x-client-ip", "x-forwarded-for"] } },
  databaseHooks: {
    user: {
      create: {
        after: async (u) => {
          await onUserCreated(u.id);
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;

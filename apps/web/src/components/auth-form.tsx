"use client";
import { checkPassword, normaliseEmail, safeNext } from "@life/core";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8.1Z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2.1v2.8A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.7 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.6-2.8Z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.1 7.1l3.6 2.8C6.6 7.3 9.1 5.4 12 5.4Z" />
    </svg>
  );
}

const KNOWN_ERRORS = ["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", "INVALID_EMAIL_OR_PASSWORD", "INVALID_EMAIL", "INVALID_PASSWORD", "PASSWORD_TOO_SHORT"] as const;
const OAUTH_ERRORS = ["access_denied", "account_not_linked", "email_not_found"] as const;

type Problem = { message: string; accountExists?: boolean };

export function AuthForm({ mode, googleEnabled }: { mode: "sign-in" | "sign-up"; googleEnabled: boolean }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next");
  const next = safeNext(rawNext);
  const query = rawNext && next !== "/today" ? `?next=${encodeURIComponent(next)}` : "";

  // Google sends people back here with ?error=... when they cancel or the link fails.
  const oauthError = params.get("error");
  const [problem, setProblem] = React.useState<Problem | null>(() =>
    oauthError ? { message: t(`oauthErrors.${(OAUTH_ERRORS as readonly string[]).includes(oauthError) ? oauthError : "generic"}`) } : null,
  );
  const [pending, setPending] = React.useState(false);
  const [googlePending, setGooglePending] = React.useState(false);
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const check = checkPassword(password);

  function describe(code: string | undefined): Problem {
    const known = (KNOWN_ERRORS as readonly string[]).includes(code ?? "");
    return {
      message: known ? t(`errors.${code}`) : t("errors.generic"),
      accountExists: code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
    };
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProblem(null);
    const f = new FormData(e.currentTarget);
    const email = normaliseEmail(String(f.get("email")));
    const pw = String(f.get("password"));
    if (mode === "sign-up" && pw.length < 8) {
      setProblem(describe("PASSWORD_TOO_SHORT"));
      return;
    }
    setPending(true);
    try {
      const res =
        mode === "sign-in"
          ? await authClient.signIn.email({ email, password: pw })
          : await authClient.signUp.email({ email, password: pw, name: String(f.get("name") ?? "").trim() || email.split("@")[0]! });
      if (res.error) {
        setProblem(describe(res.error.code));
        setPending(false);
        return;
      }
    } catch {
      setProblem({ message: t("errors.network") });
      setPending(false);
      return;
    }
    router.replace(mode === "sign-up" ? "/onboarding" : next);
    router.refresh();
  }

  async function google() {
    setProblem(null);
    setGooglePending(true);
    const origin = window.location.origin;
    try {
      const res = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${origin}${next}`,
        newUserCallbackURL: `${origin}/onboarding`,
        errorCallbackURL: `${origin}/${mode}${query}`,
      });
      // On success the browser is already navigating to Google; stay in the pending state until it does.
      if (res?.error) {
        setProblem({ message: t("googleUnavailable") });
        setGooglePending(false);
      }
    } catch {
      setProblem({ message: t("errors.network") });
      setGooglePending(false);
    }
  }

  const other = mode === "sign-in" ? `/sign-up${query}` : `/sign-in${query}`;

  return (
    <div className="animate-in">
      <h1 className="text-[26px] font-semibold tracking-[-0.03em]">{mode === "sign-in" ? t("signInTitle") : t("signUpTitle")}</h1>
      <p className="mt-1.5 text-[14px] text-text-2">{mode === "sign-in" ? t("signInSubtitle") : t("signUpSubtitle")}</p>

      <Button variant="secondary" size="lg" className="mt-7 w-full" onClick={google} type="button" disabled={!googleEnabled || googlePending || pending}>
        <GoogleMark />
        {googlePending ? t("googleRedirecting") : t("google")}
      </Button>
      {!googleEnabled && <p className="mt-2 text-center text-[12px] text-text-3">{t("googleUnavailable")}</p>}

      <div className="my-6 flex items-center gap-3 text-[12px] text-text-3">
        <span className="h-px flex-1 bg-border" />
        {t("or")}
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === "sign-up" && (
          <Field label={t("name")} htmlFor="name">
            <Input id="name" name="name" autoComplete="name" placeholder={t("namePlaceholder")} autoFocus required />
          </Field>
        )}
        <Field label={t("email")} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" autoFocus={mode === "sign-in"} required />
        </Field>
        <Field label={t("password")} htmlFor="password" hint={mode === "sign-up" && !password ? t("passwordHint") : undefined}>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              minLength={8}
              required
              className="pr-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t("hidePassword") : t("showPassword")}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-text-3 transition-colors hover:bg-surface-2 hover:text-text"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {mode === "sign-up" && password && (
            <div className="flex items-center gap-3" aria-live="polite">
              <div className="flex flex-1 gap-1" aria-hidden>
                {[1, 2, 3].map((n) => (
                  <span key={n} className={cn("h-1 flex-1 rounded-full transition-colors", check.score >= n ? (check.score === 1 ? "bg-negative" : check.score === 2 ? "bg-warning" : "bg-money") : "bg-surface-3")} />
                ))}
              </div>
              <span className="text-[12px] text-text-3">
                <span className="sr-only">{t("strengthLabel")}: </span>
                {t(`strength.${check.score as 1 | 2 | 3}`)}
              </span>
            </div>
          )}
        </Field>
        {problem && (
          <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-[13px] text-negative">
            {problem.message}{" "}
            {problem.accountExists && (
              <Link href={`/sign-in${query}`} className="font-medium underline underline-offset-2">
                {t("existingAccount")}
              </Link>
            )}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" loading={pending} disabled={googlePending}>
          {mode === "sign-in" ? t("signIn") : t("signUp")}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-text-2">
        {mode === "sign-in" ? t("noAccount") : t("haveAccount")}{" "}
        <Link href={other} className="font-medium text-text underline-offset-4 hover:underline">
          {mode === "sign-in" ? t("createOne") : t("signInLink")}
        </Link>
      </p>
    </div>
  );
}

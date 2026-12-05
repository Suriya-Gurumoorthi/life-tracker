"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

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

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/today";
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    const res =
      mode === "sign-in"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: String(f.get("name") || email.split("@")[0]) });
    setPending(false);
    if (res.error) {
      setError(res.error.message ?? "Couldn't sign you in");
      return;
    }
    router.replace(mode === "sign-up" ? "/onboarding" : next);
    router.refresh();
  }

  async function google() {
    setError(null);
    const res = await authClient.signIn.social({ provider: "google", callbackURL: `${window.location.origin}${next}`, newUserCallbackURL: `${window.location.origin}/onboarding` });
    if (res?.error) setError(res.error.message ?? "Google sign-in isn't set up on this server yet.");
  }

  return (
    <div className="animate-in">
      <h1 className="text-[26px] font-semibold tracking-[-0.03em]">{mode === "sign-in" ? t("signInTitle") : t("signUpTitle")}</h1>
      <p className="mt-1.5 text-[14px] text-text-2">{mode === "sign-in" ? t("signInSubtitle") : t("signUpSubtitle")}</p>

      <Button variant="secondary" size="lg" className="mt-7 w-full" onClick={google} type="button">
        <GoogleMark />
        {t("google")}
      </Button>

      <div className="my-6 flex items-center gap-3 text-[12px] text-text-3">
        <span className="h-px flex-1 bg-border" />
        {t("or")}
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === "sign-up" && (
          <Field label={t("name")} htmlFor="name">
            <Input id="name" name="name" autoComplete="name" required />
          </Field>
        )}
        <Field label={t("email")} htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label={t("password")} htmlFor="password" hint={mode === "sign-up" ? t("passwordHint") : undefined}>
          <Input id="password" name="password" type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} minLength={8} required />
        </Field>
        {error && (
          <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-[13px] text-negative">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          {mode === "sign-in" ? t("signIn") : t("signUp")}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-text-2">
        {mode === "sign-in" ? t("noAccount") : t("haveAccount")}{" "}
        <Link href={mode === "sign-in" ? "/sign-up" : "/sign-in"} className="font-medium text-text underline-offset-4 hover:underline">
          {mode === "sign-in" ? t("createOne") : t("signInLink")}
        </Link>
      </p>
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { getAuthConfig } from "@/lib/server";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  const { google } = await getAuthConfig();
  return (
    <Suspense>
      <AuthForm mode="sign-in" googleEnabled={google} />
    </Suspense>
  );
}

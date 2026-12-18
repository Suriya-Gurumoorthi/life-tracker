import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { getAuthConfig } from "@/lib/server";

export const metadata: Metadata = { title: "Create account" };

export default async function SignUpPage() {
  const { google } = await getAuthConfig();
  return (
    <Suspense>
      <AuthForm mode="sign-up" googleEnabled={google} />
    </Suspense>
  );
}

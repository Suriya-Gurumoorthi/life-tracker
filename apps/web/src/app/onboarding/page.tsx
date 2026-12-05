import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/server";
import { OnboardingFlow } from "./flow";

export const metadata: Metadata = { title: "Set up" };

export default async function OnboardingPage() {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (me.settings.onboarded) redirect("/today");
  return <OnboardingFlow name={me.name} />;
}

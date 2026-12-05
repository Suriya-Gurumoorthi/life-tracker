import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getMe } from "@/lib/server";

/** Every signed-in screen goes through here: auth and onboarding are checked once, on the server. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  if (!me.settings.onboarded) redirect("/onboarding");
  return <AppShell me={me}>{children}</AppShell>;
}

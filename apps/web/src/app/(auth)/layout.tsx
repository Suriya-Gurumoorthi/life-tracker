import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getMe } from "@/lib/server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (me) redirect(me.settings.onboarded ? "/today" : "/onboarding");
  const t = await getTranslations("auth");
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <main className="flex flex-col px-6 py-8 sm:px-10">
        <Logo />
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-center text-[12px] text-text-3">{t("privacy")}</p>
      </main>
      <aside className="relative hidden overflow-hidden bg-[#06281b] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-90 [background:radial-gradient(60%_50%_at_80%_10%,#0f6b45_0%,transparent_70%),radial-gradient(50%_40%_at_10%_90%,#0b4d33_0%,transparent_70%)]" />
        <div className="relative max-w-md">
          <p className="text-[32px] font-semibold leading-[1.15] tracking-[-0.03em]">{t("tagline")}</p>
        </div>
        <AuthPreview />
        <ul className="relative space-y-3 text-[14px] text-white/80">
          {(["point1", "point2", "point3"] as const).map((k) => (
            <li key={k} className="flex gap-3">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#5fe0a5]" />
              {t(k)}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

/** A static, illustrative card of the product (not live data). */
function AuthPreview() {
  return (
    <div className="relative mx-auto w-full max-w-sm rounded-2xl border border-white/10 bg-white/[0.06] p-6 shadow-2xl backdrop-blur">
      <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-white/60">Safe to spend today</p>
      <p className="num mt-2 text-[44px] font-semibold leading-none tracking-[-0.04em]">₹2,530</p>
      <p className="mt-2 text-[13px] text-white/60">₹1,840/day for the 11 days to payday</p>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full w-[62%] rounded-full bg-[#5fe0a5]" />
      </div>
      <div className="mt-5 space-y-2.5 text-[13px]">
        {[
          ["Swiggy · dinner", "−₹450"],
          ["Rent · due in 3 days", "−₹18,000"],
          ["Netflix · renews Fri", "−₹649"],
        ].map(([a, b]) => (
          <div key={a} className="flex justify-between text-white/80">
            <span>{a}</span>
            <span className="num">{b}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

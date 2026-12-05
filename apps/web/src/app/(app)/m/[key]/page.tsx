import { MODULES } from "@life/core";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Icon } from "@/components/icon";
import { Page } from "@/components/page-header";

/** Placeholder for life areas that are on the roadmap. Driven entirely by the module manifest. */
export default async function ModulePage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const mod = MODULES.find((m) => m.key === key);
  if (!mod) notFound();
  if (mod.status === "active") redirect(mod.navigation[0]?.href ?? "/today");
  const t = await getTranslations();
  const name = t(mod.nameKey);
  const tone = { habit: "bg-habit-soft text-habit", meds: "bg-meds-soft text-meds", health: "bg-health-soft text-health", money: "bg-money-soft text-money", journal: "bg-surface-2 text-text-2" }[mod.accent];
  return (
    <Page>
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <span className={`grid size-14 place-items-center rounded-2xl ${tone}`}>
          <Icon name={mod.icon} className="size-7" />
        </span>
        <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.025em]">{t("shell.comingSoonTitle", { name })}</h1>
        <p className="mt-2 max-w-md text-[14px] leading-relaxed text-text-2">{t("shell.comingSoonBody", { name })}</p>
      </div>
    </Page>
  );
}

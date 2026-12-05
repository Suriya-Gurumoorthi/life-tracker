"use client";
import { ACCOUNT_KINDS, LIABILITY_KINDS, type AccountKind } from "@life/core/finance";
import { ArrowLeft, Check, Plus, Sparkles, Trash, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, NativeSelect } from "@/components/ui/input";
import { errorMessage, post } from "@/lib/api";
import { parseRupees } from "@/lib/format";
import { cn } from "@/lib/utils";

type Draft = { key: number; name: string; kind: AccountKind; balance: string };

const DEFAULT_ACCOUNTS: Draft[] = [
  { key: 1, name: "Savings account", kind: "bank", balance: "" },
  { key: 2, name: "Cash", kind: "cash", balance: "" },
];

export function OnboardingFlow({ name }: { name: string }) {
  const t = useTranslations("onboarding");
  const tc = useTranslations("common");
  const router = useRouter();
  const [step, setStep] = React.useState(0);
  const [payday, setPayday] = React.useState("1");
  const [income, setIncome] = React.useState("");
  const [buffer, setBuffer] = React.useState("5000");
  const [demo, setDemo] = React.useState<boolean | null>(null);
  const [accounts, setAccounts] = React.useState<Draft[]>(DEFAULT_ACCOUNTS);
  const [pending, setPending] = React.useState(false);

  // Sample data brings its own accounts, so the accounts step is only for a fresh start.
  const steps = demo === false ? 3 : 2;

  async function finish(withDemo: boolean) {
    setPending(true);
    try {
      await post("/onboarding", {
        paydayOfMonth: Number(payday),
        monthlyIncomeMinor: parseRupees(income) ?? undefined,
        bufferMinor: parseRupees(buffer) ?? 0,
        loadDemoData: withDemo,
        accounts: withDemo
          ? []
          : accounts
              .filter((a) => a.name.trim())
              .map((a) => ({ name: a.name.trim(), kind: a.kind, openingBalanceMinor: parseRupees(a.balance) ?? 0 })),
      });
      router.replace("/today");
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
      setPending(false);
    }
  }

  return (
    <div className="min-h-svh">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-6 py-6">
        <Logo />
        <span className="text-[13px] text-text-3">{t("step", { n: step + 1, total: steps })}</span>
      </header>
      <div className="mx-auto max-w-2xl px-6">
        <div className="flex gap-1.5" aria-hidden>
          {Array.from({ length: steps }, (_, i) => (
            <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i <= step ? "bg-money" : "bg-surface-3")} />
          ))}
        </div>
      </div>

      <main className="mx-auto max-w-2xl px-6 pb-24 pt-10">
        {step === 0 && (
          <section key="cycle" className="animate-in">
            <p className="text-[13px] font-medium text-money">Hi {name.split(" ")[0]}</p>
            <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.03em]">{t("cycleTitle")}</h1>
            <p className="mt-2 max-w-lg text-[15px] text-text-2">{t("cycleBody")}</p>
            <div className="mt-8 grid gap-5 sm:max-w-sm">
              <Field label={t("payday")} htmlFor="payday" hint={t("paydayHint")}>
                <NativeSelect id="payday" value={payday} onChange={(e) => setPayday(e.target.value)}>
                  {Array.from({ length: 31 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {ordinal(i + 1)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={t("income")} htmlFor="income" hint={t("incomeHint")}>
                <MoneyInput id="income" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="85,000" />
              </Field>
              <Field label={t("buffer")} htmlFor="buffer" hint={t("bufferHint")}>
                <MoneyInput id="buffer" value={buffer} onChange={(e) => setBuffer(e.target.value)} />
              </Field>
            </div>
            <div className="mt-10">
              <Button variant="primary" size="lg" onClick={() => setStep(1)}>
                {tc("continue")}
              </Button>
            </div>
          </section>
        )}

        {step === 1 && (
          <section key="start" className="animate-in">
            <h1 className="text-[28px] font-semibold tracking-[-0.03em]">{t("startTitle")}</h1>
            <p className="mt-2 text-[15px] text-text-2">{t("startBody")}</p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <Choice selected={demo === true} onClick={() => setDemo(true)} icon={<Sparkles />} title={t("demoTitle")} body={t("demoBody")} />
              <Choice selected={demo === false} onClick={() => setDemo(false)} icon={<Wallet />} title={t("freshTitle")} body={t("freshBody")} />
            </div>
            <div className="mt-10 flex items-center gap-2">
              <Button variant="ghost" size="lg" onClick={() => setStep(0)}>
                <ArrowLeft />
                {tc("back")}
              </Button>
              <Button variant="primary" size="lg" disabled={demo === null} loading={pending && demo === true} onClick={() => (demo ? finish(true) : setStep(2))}>
                {demo ? t("finish") : tc("continue")}
              </Button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section key="accounts" className="animate-in">
            <h1 className="text-[28px] font-semibold tracking-[-0.03em]">{t("accountsTitle")}</h1>
            <p className="mt-2 text-[15px] text-text-2">{t("accountsBody")}</p>
            <div className="mt-8 space-y-3">
              {accounts.map((a, i) => (
                <div key={a.key} className="grid grid-cols-[1fr_auto] items-end gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-[1.3fr_1fr_1fr_auto]">
                  <Field label={t("accountName")} className="col-span-2 sm:col-span-1">
                    <Input value={a.name} onChange={(e) => setAccounts((xs) => xs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  </Field>
                  <Field label={t("accountKind")}>
                    <NativeSelect value={a.kind} onChange={(e) => setAccounts((xs) => xs.map((x, j) => (j === i ? { ...x, kind: e.target.value as AccountKind } : x)))}>
                      {ACCOUNT_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {t(`kinds.${k}`)}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label={LIABILITY_KINDS.includes(a.kind) ? t("owed") : t("balance")}>
                    <MoneyInput value={a.balance} placeholder="0" onChange={(e) => setAccounts((xs) => xs.map((x, j) => (j === i ? { ...x, balance: e.target.value } : x)))} />
                  </Field>
                  <Button variant="ghost" size="icon" aria-label={tc("delete")} onClick={() => setAccounts((xs) => xs.filter((_, j) => j !== i))}>
                    <Trash />
                  </Button>
                </div>
              ))}
              <Button variant="secondary" onClick={() => setAccounts((xs) => [...xs, { key: Date.now(), name: "", kind: "credit_card", balance: "" }])}>
                <Plus />
                {t("addAccount")}
              </Button>
            </div>
            <div className="mt-10 flex items-center gap-2">
              <Button variant="ghost" size="lg" onClick={() => setStep(1)}>
                <ArrowLeft />
                {tc("back")}
              </Button>
              <Button variant="primary" size="lg" loading={pending} onClick={() => finish(false)}>
                {t("finish")}
              </Button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function Choice({ selected, onClick, icon, title, body }: { selected: boolean; onClick: () => void; icon: React.ReactNode; title: string; body: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "relative rounded-xl border bg-surface p-5 text-left shadow-sm transition-[border-color,box-shadow] hover:border-border-strong",
        selected ? "border-money ring-3 ring-money/15" : "border-border",
      )}
    >
      <span className="grid size-10 place-items-center rounded-lg bg-money-soft text-money-strong [&_svg]:size-5">{icon}</span>
      <span className="mt-4 block text-[15px] font-semibold">{title}</span>
      <span className="mt-1 block text-[13px] leading-relaxed text-text-2">{body}</span>
      {selected && (
        <span className="absolute right-4 top-4 grid size-5 place-items-center rounded-full bg-money text-white">
          <Check className="size-3.5" />
        </span>
      )}
    </button>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]!);
}

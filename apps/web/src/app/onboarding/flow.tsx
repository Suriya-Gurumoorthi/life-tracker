"use client";
import { ACCOUNT_KINDS, FOCUS_AREAS, INCOME_TYPES, LIABILITY_KINDS, LOG_STYLES, type AccountKind } from "@life/core/finance";
import { ArrowLeft, Check, Plus, Sparkles, Trash, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, NativeSelect } from "@/components/ui/input";
import { errorMessage, post } from "@/lib/api";
import { money, parseRupees } from "@/lib/format";
import { cn } from "@/lib/utils";

type Draft = { key: number; name: string; kind: AccountKind; balance: string };
type Focus = (typeof FOCUS_AREAS)[number];
type IncomeType = (typeof INCOME_TYPES)[number];
type LogStyle = (typeof LOG_STYLES)[number];
type Step = "focus" | "income" | "costs" | "goal" | "start" | "accounts" | "log";

const FOCUS_ICONS: Record<Focus, string> = {
  safe_to_spend: "wallet",
  stop_overspending: "gauge",
  save_goal: "target",
  bills: "repeat",
  debt: "landmark",
  net_worth: "layout-dashboard",
};
const GOAL_ICONS = ["shield", "plane", "laptop", "home", "car", "graduation-cap", "gift", "target"] as const;
const SPENDABLE: AccountKind[] = ["bank", "cash", "wallet"];
const BUFFER_PRESETS = [5000, 10000, 25000];
const QUICK_ACCOUNTS: Array<{ name: string; kind: AccountKind }> = [
  { name: "Savings account", kind: "bank" },
  { name: "Credit card", kind: "credit_card" },
  { name: "Cash", kind: "cash" },
  { name: "UPI wallet", kind: "wallet" },
  { name: "Loan / EMI", kind: "loan" },
];

export function OnboardingFlow({ name }: { name: string }) {
  const t = useTranslations("onboarding");
  const tc = useTranslations("common");
  const router = useRouter();

  const [idx, setIdx] = React.useState(0);
  const [focus, setFocus] = React.useState<Focus[]>(["safe_to_spend"]);
  const [incomeType, setIncomeType] = React.useState<IncomeType>("salaried");
  const [payday, setPayday] = React.useState("1");
  const [income, setIncome] = React.useState("");
  const [fixedCosts, setFixedCosts] = React.useState("");
  const [buffer, setBuffer] = React.useState("5000");
  const [goalOn, setGoalOn] = React.useState(false);
  const [goalIcon, setGoalIcon] = React.useState<(typeof GOAL_ICONS)[number]>("shield");
  const [goalName, setGoalName] = React.useState("");
  const [goalTarget, setGoalTarget] = React.useState("");
  const [goalMonthly, setGoalMonthly] = React.useState("");
  const [goalDate, setGoalDate] = React.useState("");
  const [demo, setDemo] = React.useState<boolean | null>(null);
  const [accounts, setAccounts] = React.useState<Draft[]>([{ key: 1, name: "Savings account", kind: "bank", balance: "" }]);
  const [logStyle, setLogStyle] = React.useState<LogStyle>("both");
  const [pending, setPending] = React.useState(false);
  const [nudged, setNudged] = React.useState(false);

  // Sample data brings its own accounts, so the accounts and logging steps are only for a fresh start.
  const steps: Step[] = demo === true ? ["focus", "income", "costs", "goal", "start"] : ["focus", "income", "costs", "goal", "start", "accounts", "log"];
  const step = steps[Math.min(idx, steps.length - 1)]!;
  const isLast = idx === steps.length - 1;

  const incomeMinor = parseRupees(income) ?? 0;
  const fixedMinor = parseRupees(fixedCosts) ?? 0;
  const bufferMinor = parseRupees(buffer) ?? 0;
  const goalMonthlyMinor = goalOn ? (parseRupees(goalMonthly) ?? 0) : 0;
  const goalTargetMinor = parseRupees(goalTarget) ?? 0;
  const goalReady = goalOn && goalName.trim().length > 0 && goalTargetMinor > 0;
  const variable = incomeType !== "salaried";
  // Safe-to-spend starts from cash you can actually spend, so at least one such account needs a balance.
  const onHandMinor = accounts.filter((a) => SPENDABLE.includes(a.kind)).reduce((n, a) => n + (parseRupees(a.balance) ?? 0), 0);
  const missingBalance = onHandMinor <= 0;

  const next = () => setIdx((i) => Math.min(i + 1, steps.length - 1));
  const back = () => setIdx((i) => Math.max(i - 1, 0));

  // On step change, move focus to the heading so keyboard and screen-reader users land in the right place.
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (step === "start") {
      if (demo === null) return;
      if (demo) void finish(true);
      else next();
      return;
    }
    if (step === "accounts" && missingBalance && !nudged) {
      setNudged(true);
      document.getElementById("balance-notice")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (isLast) void finish(false);
    else next();
  }

  async function finish(withDemo: boolean) {
    setPending(true);
    try {
      const res = await post<{ ok: true; next: string }>("/onboarding", {
        paydayOfMonth: Number(payday),
        incomeType,
        monthlyIncomeMinor: parseRupees(income) ?? undefined,
        fixedCostsMinor: parseRupees(fixedCosts) ?? undefined,
        bufferMinor,
        focus,
        logStyle: withDemo ? undefined : logStyle,
        loadDemoData: withDemo,
        goal: !withDemo && goalReady ? { name: goalName.trim(), icon: goalIcon, targetMinor: goalTargetMinor, monthlyContributionMinor: goalMonthlyMinor, targetDate: goalDate || null } : undefined,
        accounts: withDemo ? [] : accounts.filter((a) => a.name.trim()).map((a) => ({ name: a.name.trim(), kind: a.kind, openingBalanceMinor: parseRupees(a.balance) ?? 0 })),
      });
      router.replace(res.next);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
      setPending(false);
    }
  }

  const canContinue = step === "start" ? demo !== null : step === "goal" ? !goalOn || goalReady : true;
  const presetNames = GOAL_ICONS.map((i) => t(`goalPresets.${i}`));

  return (
    <div className="min-h-svh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Logo />
        <span className="text-[13px] text-text-3" aria-live="polite">
          {t("step", { n: idx + 1, total: steps.length })}
        </span>
      </header>
      <div className="mx-auto max-w-5xl px-6">
        <div className="flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={idx + 1} aria-label={t("step", { n: idx + 1, total: steps.length })}>
          {steps.map((s, i) => (
            <span key={s} className={cn("h-1 flex-1 rounded-full transition-colors duration-300", i <= idx ? "bg-money" : "bg-surface-3")} />
          ))}
        </div>
      </div>

      <div className="mx-auto grid max-w-5xl gap-10 px-6 pb-24 pt-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <main>
          <form onSubmit={onSubmit} key={step} className="animate-in">
            {step === "focus" && (
              <section>
                <p className="text-[13px] font-medium text-money">Hi {name.split(" ")[0]}</p>
                <Heading ref={headingRef}>{t("focusTitle")}</Heading>
                <p className="mt-2 max-w-lg text-[15px] text-text-2">{t("focusBody")}</p>
                <div className="mt-8 grid gap-3 sm:grid-cols-2" role="group" aria-label={t("focusTitle")}>
                  {FOCUS_AREAS.map((f) => (
                    <Choice
                      key={f}
                      selected={focus.includes(f)}
                      onClick={() => setFocus((xs) => (xs.includes(f) ? xs.filter((x) => x !== f) : [...xs, f]))}
                      icon={<Icon name={FOCUS_ICONS[f]} />}
                      title={t(`focus.${f}.t`)}
                      body={t(`focus.${f}.b`)}
                      compact
                    />
                  ))}
                </div>
              </section>
            )}

            {step === "income" && (
              <section>
                <Heading ref={headingRef}>{t("incomeTitle")}</Heading>
                <p className="mt-2 max-w-lg text-[15px] text-text-2">{t("incomeBody")}</p>
                <div className="mt-8 flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t("incomeTypeLabel")}>
                  <span className="mr-1 text-[14px] text-text-2">{t("incomeTypeLabel")}</span>
                  {INCOME_TYPES.map((k) => (
                    <Pill key={k} radio selected={incomeType === k} onClick={() => setIncomeType(k)}>
                      {t(`incomeType.${k}`)}
                    </Pill>
                  ))}
                </div>
                <div className="mt-8 grid gap-5 sm:max-w-sm">
                  <Field label={variable ? t("paydayVariable") : t("payday")} htmlFor="payday" hint={variable ? t("paydayVariableHint") : t("paydayHint")}>
                    <NativeSelect id="payday" value={payday} onChange={(e) => setPayday(e.target.value)}>
                      {Array.from({ length: 31 }, (_, i) => (
                        <option key={i + 1} value={i + 1}>
                          {ordinal(i + 1)}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field label={variable ? t("incomeVariable") : t("income")} htmlFor="income" hint={variable ? t("incomeVariableHint") : t("incomeHint")}>
                    <MoneyInput id="income" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="85,000" />
                  </Field>
                </div>
              </section>
            )}

            {step === "costs" && (
              <section>
                <Heading ref={headingRef}>{t("costsTitle")}</Heading>
                <p className="mt-2 max-w-lg text-[15px] text-text-2">{t("costsBody")}</p>
                <div className="mt-8 grid gap-6 sm:max-w-sm">
                  <Field label={t("fixedCosts")} htmlFor="fixed" hint={t("fixedCostsHint")}>
                    <MoneyInput id="fixed" value={fixedCosts} onChange={(e) => setFixedCosts(e.target.value)} placeholder="25,000" />
                  </Field>
                  <div className="grid gap-2">
                    <Field label={t("buffer")} htmlFor="buffer" hint={t("bufferHint")}>
                      <MoneyInput id="buffer" value={buffer} onChange={(e) => setBuffer(e.target.value)} />
                    </Field>
                    <div className="flex flex-wrap gap-2" role="group" aria-label={t("bufferPresets")}>
                      {BUFFER_PRESETS.map((v) => (
                        <Pill key={v} selected={bufferMinor === v * 100} onClick={() => setBuffer(String(v))}>
                          {money(v * 100, { compact: true })}
                        </Pill>
                      ))}
                      {fixedMinor > 0 && (
                        <Pill selected={bufferMinor === fixedMinor} onClick={() => setBuffer(String(Math.round(fixedMinor / 100)))}>
                          {t("bufferOneMonth")}
                        </Pill>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {step === "goal" && (
              <section>
                <Heading ref={headingRef}>{t("goalTitle")}</Heading>
                <p className="mt-2 max-w-lg text-[15px] text-text-2">{t("goalBody")}</p>
                <div className="mt-8 flex flex-wrap gap-2" role="radiogroup" aria-label={t("goalTitle")}>
                  {GOAL_ICONS.map((i) => (
                    <Pill
                      key={i}
                      radio
                      selected={goalOn && goalIcon === i}
                      onClick={() => {
                        setGoalOn(true);
                        setGoalIcon(i);
                        if (!goalName.trim() || presetNames.includes(goalName)) setGoalName(t(`goalPresets.${i}`));
                      }}
                    >
                      <Icon name={i} className="size-4" />
                      {t(`goalPresets.${i}`)}
                    </Pill>
                  ))}
                </div>
                {goalOn && (
                  <div className="mt-8 grid animate-in gap-5 sm:max-w-sm">
                    <Field label={t("goalName")} htmlFor="g-name">
                      <Input id="g-name" value={goalName} onChange={(e) => setGoalName(e.target.value)} maxLength={60} />
                    </Field>
                    <Field label={t("goalTarget")} htmlFor="g-target">
                      <MoneyInput id="g-target" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} placeholder="1,00,000" />
                    </Field>
                    <Field label={t("goalMonthly")} htmlFor="g-monthly" hint={t("goalMonthlyHint")}>
                      <MoneyInput id="g-monthly" value={goalMonthly} onChange={(e) => setGoalMonthly(e.target.value)} placeholder="5,000" />
                    </Field>
                    <Field label={t("goalDate")} htmlFor="g-date">
                      <Input id="g-date" type="date" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
                    </Field>
                  </div>
                )}
              </section>
            )}

            {step === "start" && (
              <section>
                <Heading ref={headingRef}>{t("startTitle")}</Heading>
                <p className="mt-2 text-[15px] text-text-2">{t("startBody")}</p>
                <div className="mt-8 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("startTitle")}>
                  <Choice selected={demo === true} onClick={() => setDemo(true)} icon={<Sparkles />} title={t("demoTitle")} body={t("demoBody")} radio />
                  <Choice selected={demo === false} onClick={() => setDemo(false)} icon={<Wallet />} title={t("freshTitle")} body={t("freshBody")} radio />
                </div>
              </section>
            )}

            {step === "accounts" && (
              <section>
                <Heading ref={headingRef}>{t("accountsTitle")}</Heading>
                <p className="mt-2 text-[15px] text-text-2">{t("accountsBody")}</p>
                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <span className="text-[13px] text-text-3">{t("accountsQuick")}</span>
                  {QUICK_ACCOUNTS.map((q) => (
                    <Pill key={q.name} onClick={() => setAccounts((xs) => [...xs, { key: Date.now() + xs.length, name: q.name, kind: q.kind, balance: "" }])}>
                      <Plus className="size-3.5" />
                      {q.name}
                    </Pill>
                  ))}
                </div>
                <div
                  id="balance-notice"
                  role={missingBalance ? "alert" : "status"}
                  className={cn(
                    "mt-6 rounded-xl border p-4 text-[13px] leading-relaxed",
                    missingBalance ? (nudged ? "border-negative bg-negative/10" : "border-warning/50 bg-warning/10") : "border-money/40 bg-money-soft text-money-strong",
                  )}
                >
                  {missingBalance ? (
                    <>
                      <p className="font-semibold text-text">{t("balanceWarnTitle")}</p>
                      <p className="mt-1 text-text-2">{t("balanceWarnBody")}</p>
                    </>
                  ) : (
                    <p className="font-medium">{t("balanceOk", { amount: money(onHandMinor) })}</p>
                  )}
                </div>
                <div className="mt-4 space-y-3">
                  {accounts.map((a, i) => (
                    <div key={a.key} className="relative grid grid-cols-2 items-end gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-[1.3fr_1fr_1fr_auto]">
                      <Field label={t("accountName")} className="col-span-2 pr-10 sm:col-span-1 sm:pr-0">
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
                        <MoneyInput value={a.balance} placeholder={SPENDABLE.includes(a.kind) ? t("balancePlaceholder") : "0"} aria-invalid={nudged && missingBalance && SPENDABLE.includes(a.kind) && !a.balance ? true : undefined} onChange={(e) => setAccounts((xs) => xs.map((x, j) => (j === i ? { ...x, balance: e.target.value } : x)))} />
                      </Field>
                      <Button type="button" variant="ghost" size="icon" className="absolute right-2 top-2 sm:static" aria-label={tc("delete")} onClick={() => setAccounts((xs) => xs.filter((_, j) => j !== i))}>
                        <Trash />
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {step === "log" && (
              <section>
                <Heading ref={headingRef}>{t("logTitle")}</Heading>
                <p className="mt-2 max-w-lg text-[15px] text-text-2">{t("logBody")}</p>
                <div className="mt-8 grid gap-3" role="radiogroup" aria-label={t("logTitle")}>
                  {LOG_STYLES.map((l) => (
                    <Choice key={l} selected={logStyle === l} onClick={() => setLogStyle(l)} icon={<Icon name={l === "quick" ? "plus-circle" : l === "import" ? "upload" : "sparkles"} />} title={t(`log.${l}.t`)} body={t(`log.${l}.b`)} compact radio />
                  ))}
                </div>
              </section>
            )}

            <div className="mt-10 flex flex-wrap items-center gap-2">
              {idx > 0 && (
                <Button type="button" variant="ghost" size="lg" onClick={back}>
                  <ArrowLeft />
                  {tc("back")}
                </Button>
              )}
              <Button type="submit" variant="primary" size="lg" disabled={!canContinue} loading={pending}>
                {isLast || (step === "start" && demo) ? t("finish") : step === "accounts" && nudged && missingBalance ? t("continueAnyway") : tc("continue")}
              </Button>
              {step === "goal" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  onClick={() => {
                    setGoalOn(false);
                    next();
                  }}
                >
                  {t("skip")}
                </Button>
              )}
            </div>
          </form>
        </main>

        <aside className="hidden lg:block" aria-label={t("yourSetup")}>
          <Preview
            payday={Number(payday)}
            incomeMinor={incomeMinor}
            fixedMinor={fixedMinor}
            bufferMinor={bufferMinor}
            goal={goalReady ? { name: goalName.trim(), monthlyMinor: goalMonthlyMinor } : null}
            accountCount={demo === true ? null : accounts.filter((a) => a.name.trim()).length}
            onHandMinor={onHandMinor}
            show={{ costs: idx >= steps.indexOf("costs"), goal: idx > steps.indexOf("goal"), accounts: step === "accounts" || step === "log" }}
          />
        </aside>
      </div>
    </div>
  );
}

/** Live read-back of what the answers add up to, so the questions feel like they're doing something. */
function Preview({
  payday,
  incomeMinor,
  fixedMinor,
  bufferMinor,
  goal,
  accountCount,
  onHandMinor,
  show,
}: {
  payday: number;
  incomeMinor: number;
  fixedMinor: number;
  bufferMinor: number;
  goal: { name: string; monthlyMinor: number } | null;
  accountCount: number | null;
  onHandMinor: number;
  show: { costs: boolean; goal: boolean; accounts: boolean };
}) {
  const t = useTranslations("onboarding");
  const daysToPayday = React.useMemo(() => daysUntilPayday(payday), [payday]);
  const planMinor = incomeMinor > 0 ? incomeMinor - (goal?.monthlyMinor ?? 0) : 0;
  const freeMinor = incomeMinor - fixedMinor - (goal?.monthlyMinor ?? 0);
  return (
    <div className="sticky top-8 rounded-xl border border-border bg-surface p-5 shadow-sm">
      <p className="text-[12px] font-medium uppercase tracking-wide text-text-3">{t("yourSetup")}</p>
      <dl className="mt-4 space-y-4 text-[13px]">
        <div>
          <dt className="text-text-3">{t("preview.cycle")}</dt>
          <dd className="mt-0.5 font-medium">{t("preview.payday", { day: ordinal(payday) })}</dd>
          <dd className="text-text-2">{t("preview.nextPayday", { n: daysToPayday })}</dd>
        </div>
        <div>
          <dt className="text-text-3">{t("preview.daily")}</dt>
          {incomeMinor > 0 ? (
            <>
              <dd className="num mt-0.5 text-[22px] font-semibold tracking-[-0.02em] text-money-strong">{money(Math.max(0, Math.round(freeMinor / 3000) * 100))}</dd>
              <dd className="mt-1 text-[12px] leading-relaxed text-text-3">{t("preview.dailyHint")}</dd>
            </>
          ) : (
            <dd className="mt-0.5 text-text-3">{t("preview.needIncome")}</dd>
          )}
        </div>
        {show.costs && (
          <div className="animate-in">
            <dt className="text-text-3">{t("preview.buffer")}</dt>
            <dd className="num mt-0.5 font-medium">{money(bufferMinor)}</dd>
          </div>
        )}
        {show.goal && goal && (
          <div className="animate-in">
            <dt className="text-text-3">{t("preview.goal", { name: goal.name })}</dt>
            {goal.monthlyMinor > 0 && <dd className="num mt-0.5 font-medium">{money(goal.monthlyMinor)}/mo</dd>}
          </div>
        )}
        {show.goal && planMinor > 0 && (
          <div className="animate-in">
            <dt className="text-text-3">{t("preview.plan")}</dt>
            <dd className="num mt-0.5 font-medium">{money(planMinor)}</dd>
            <dd className="text-[12px] text-text-3">{t("preview.planHint")}</dd>
          </div>
        )}
        {show.accounts && accountCount !== null && (
          <div className="animate-in">
            <dt className="text-text-3">{t("preview.onHand")}</dt>
            <dd className="num mt-0.5 font-medium">{money(onHandMinor)}</dd>
            <dd className="text-text-2">{t("preview.accounts", { n: accountCount })}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

const Heading = React.forwardRef<HTMLHeadingElement, { children: React.ReactNode }>(({ children }, ref) => (
  <h1 ref={ref} tabIndex={-1} className="mt-1 text-[28px] font-semibold tracking-[-0.03em] outline-none">
    {children}
  </h1>
));
Heading.displayName = "Heading";

function Pill({ selected, onClick, children, radio }: { selected?: boolean; onClick: () => void; children: React.ReactNode; radio?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...(radio ? { role: "radio", "aria-checked": !!selected } : { "aria-pressed": selected })}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
        selected ? "border-money bg-money-soft text-money-strong" : "border-border bg-surface text-text-2 hover:border-border-strong hover:bg-surface-2",
      )}
    >
      {children}
    </button>
  );
}

function Choice({ selected, onClick, icon, title, body, compact, radio }: { selected: boolean; onClick: () => void; icon: React.ReactNode; title: string; body: string; compact?: boolean; radio?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...(radio ? { role: "radio", "aria-checked": selected } : { "aria-pressed": selected })}
      className={cn(
        "relative rounded-xl border bg-surface text-left shadow-sm transition-[border-color,box-shadow] hover:border-border-strong",
        compact ? "flex items-start gap-4 p-4 pr-12" : "p-5",
        selected ? "border-money ring-3 ring-money/15" : "border-border",
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-money-soft text-money-strong [&_svg]:size-5">{icon}</span>
      <span className="block">
        <span className={cn("block text-[15px] font-semibold", !compact && "mt-4")}>{title}</span>
        <span className="mt-1 block text-[13px] leading-relaxed text-text-2">{body}</span>
      </span>
      {selected && (
        <span className="absolute right-4 top-4 grid size-5 place-items-center rounded-full bg-money text-white">
          <Check className="size-3.5" />
        </span>
      )}
    </button>
  );
}

function daysUntilPayday(payday: number): number {
  const now = new Date();
  const dim = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), now.getMonth(), Math.min(payday, dim(now.getFullYear(), now.getMonth())));
  if (target <= startOfToday) {
    const y = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
    const m = (now.getMonth() + 1) % 12;
    target = new Date(y, m, Math.min(payday, dim(y, m)));
  }
  return Math.round((target.getTime() - startOfToday.getTime()) / 86_400_000);
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]!);
}

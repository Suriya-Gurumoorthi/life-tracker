import { cn } from "@/lib/utils";

export function Logo({ className, withName = true }: { className?: string; withName?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 64 64" className="size-7 shrink-0" aria-hidden>
        <rect width="64" height="64" rx="14" className="fill-money" />
        <path d="M18 40c5-1 8-5 10-10s5-9 10-10c4-1 7 1 8 4" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        <circle cx="46" cy="40" r="5" fill="#fff" />
      </svg>
      {withName && <span className="text-[15px] font-semibold tracking-[-0.02em]">Life Tracker</span>}
    </span>
  );
}

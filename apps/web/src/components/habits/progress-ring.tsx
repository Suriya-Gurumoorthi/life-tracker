import { cn } from "@/lib/utils";

/** A small ring showing how much of today is done. */
export function ProgressRing({ done, due, size = 56, className, label }: { done: number; due: number; size?: number; className?: string; label?: string }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const pct = due === 0 ? 0 : Math.min(1, done / due);
  return (
    <div className={cn("relative grid shrink-0 place-items-center", className)} style={{ width: size, height: size }} role="img" aria-label={label ?? `${done} of ${due}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={6} className="stroke-surface-3" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={6} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="stroke-habit transition-[stroke-dashoffset] duration-500" />
      </svg>
      <span className="num absolute text-[13px] font-semibold">
        {done}/{due}
      </span>
    </div>
  );
}

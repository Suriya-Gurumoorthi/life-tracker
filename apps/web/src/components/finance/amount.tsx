import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Every amount on screen goes through this: tabular figures, Indian grouping,
 * a true minus sign, and green only for money coming in.
 */
export function Amount({ minor, className, signed = true, colored = true, compact = false }: { minor: number; className?: string; signed?: boolean; colored?: boolean; compact?: boolean }) {
  return (
    <span className={cn("num whitespace-nowrap", colored && minor > 0 && "text-positive", className)}>
      {money(signed ? minor : Math.abs(minor), { signed: signed && minor > 0, compact })}
    </span>
  );
}

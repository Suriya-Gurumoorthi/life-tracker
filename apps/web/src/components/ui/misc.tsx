"use client";
import * as CB from "@radix-ui/react-checkbox";
import * as SW from "@radix-ui/react-switch";
import * as TB from "@radix-ui/react-tabs";
import { Check, Minus } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({ className, tone = "neutral", ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "money" | "negative" | "warning" | "outline" }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11.5px] font-medium",
        tone === "neutral" && "bg-surface-2 text-text-2",
        tone === "money" && "bg-money-soft text-money-strong",
        tone === "negative" && "bg-negative-soft text-negative",
        tone === "warning" && "bg-warning-soft text-warning",
        tone === "outline" && "border border-border text-text-2",
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-2", className)} />;
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-surface-2 px-1 font-sans text-[11px] font-medium text-text-3", className)}>{children}</kbd>;
}

export function Checkbox({ className, checked, ...props }: React.ComponentPropsWithoutRef<typeof CB.Root>) {
  return (
    <CB.Root
      checked={checked}
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-[4px] border border-border-strong bg-surface shadow-sm transition-colors data-[state=checked]:border-text data-[state=checked]:bg-text data-[state=indeterminate]:border-text data-[state=indeterminate]:bg-text",
        className,
      )}
      {...props}
    >
      <CB.Indicator className="text-surface">{checked === "indeterminate" ? <Minus className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}</CB.Indicator>
    </CB.Root>
  );
}

export function Switch({ className, ...props }: React.ComponentPropsWithoutRef<typeof SW.Root>) {
  return (
    <SW.Root className={cn("relative h-5 w-9 shrink-0 rounded-full bg-surface-3 transition-colors data-[state=checked]:bg-money", className)} {...props}>
      <SW.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[18px]" />
    </SW.Root>
  );
}

export const Tabs = TB.Root;
export function TabsList({ className, ...props }: React.ComponentPropsWithoutRef<typeof TB.List>) {
  return <TB.List className={cn("inline-flex h-9 items-center gap-0.5 rounded-lg bg-surface-2 p-0.5", className)} {...props} />;
}
export function TabsTrigger({ className, ...props }: React.ComponentPropsWithoutRef<typeof TB.Trigger>) {
  return (
    <TB.Trigger
      className={cn("inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium text-text-2 transition-colors hover:text-text data-[state=active]:bg-surface data-[state=active]:text-text data-[state=active]:shadow-sm", className)}
      {...props}
    />
  );
}
export const TabsContent = TB.Content;

/** A horizontal meter. `marker` draws a tick (e.g. where you should be by today). */
export function Meter({ value, max, marker, tone = "money", className }: { value: number; max: number; marker?: number; tone?: "money" | "negative" | "warning" | "neutral"; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const markerPct = marker !== undefined && max > 0 ? Math.min(100, (marker / max) * 100) : null;
  return (
    <div className={cn("relative h-1.5 w-full overflow-visible rounded-full bg-surface-2", className)} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500",
          tone === "money" && "bg-money",
          tone === "negative" && "bg-negative",
          tone === "warning" && "bg-warning",
          tone === "neutral" && "bg-text-3",
        )}
        style={{ width: `${pct}%` }}
      />
      {markerPct !== null && <div className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-text/60" style={{ left: `calc(${markerPct}% - 1px)` }} />}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: React.ReactNode; title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {icon && <div className="mb-3 grid size-11 place-items-center rounded-xl bg-surface-2 text-text-2 [&_svg]:size-5">{icon}</div>}
      <p className="text-[14px] font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-text-2">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

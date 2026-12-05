import { cn } from "@/lib/utils";

/** The title row every screen starts with. */
export function PageHeader({ title, description, actions, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}>
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.025em] sm:text-[24px]">{title}</h1>
        {description && <p className="mt-1 text-[13.5px] text-text-2">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Centred content column. `wide` for tables and dashboards. */
export function Page({ children, wide = false, className }: { children: React.ReactNode; wide?: boolean; className?: string }) {
  return <div className={cn("mx-auto w-full px-4 pb-28 pt-6 sm:px-6 md:pb-12 lg:px-8 lg:pt-8", wide ? "max-w-[1200px]" : "max-w-[880px]", className)}>{children}</div>;
}

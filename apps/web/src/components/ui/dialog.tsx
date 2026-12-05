"use client";
import * as D from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

interface ContentProps extends Omit<React.ComponentPropsWithoutRef<typeof D.Content>, "title"> {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** "center" dialog, or a "sheet" that slides from the right (full screen on phones). */
  variant?: "center" | "sheet";
  hideTitle?: boolean;
  footer?: React.ReactNode;
}

export const DialogContent = React.forwardRef<HTMLDivElement, ContentProps>(({ className, title, description, variant = "center", hideTitle, footer, children, ...props }, ref) => (
  <D.Portal>
    <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-in" />
    <D.Content
      ref={ref}
      className={cn(
        "fixed z-50 flex flex-col bg-surface shadow-lg outline-none",
        variant === "center" &&
          "inset-x-0 bottom-0 max-h-[92svh] rounded-t-2xl border-t border-border data-[state=open]:animate-pop sm:inset-auto sm:left-1/2 sm:top-[12vh] sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:rounded-xl sm:border",
        variant === "sheet" && "inset-y-0 right-0 w-full border-l border-border data-[state=open]:animate-sheet sm:max-w-md",
        className,
      )}
      {...props}
    >
      <div className={cn("flex items-start justify-between gap-4 px-5 pb-2 pt-5", hideTitle && "sr-only")}>
        <div className="min-w-0">
          <D.Title className="text-[16px] font-semibold tracking-[-0.01em]">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-[13px] text-text-2">{description}</D.Description> : <D.Description className="sr-only">{typeof title === "string" ? title : "Dialog"}</D.Description>}
        </div>
        <D.Close className="-mr-1.5 -mt-1 rounded-md p-1.5 text-text-3 transition-colors hover:bg-surface-2 hover:text-text" aria-label="Close">
          <X className="size-4" />
        </D.Close>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-2">{children}</div>
      {footer && <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3 pb-safe">{footer}</div>}
    </D.Content>
  </D.Portal>
));
DialogContent.displayName = "DialogContent";

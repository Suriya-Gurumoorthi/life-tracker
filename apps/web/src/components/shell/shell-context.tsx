"use client";
import type { MeDTO, TransactionDTO } from "@life/core/finance";
import * as React from "react";

/** What any screen can ask the shell to do: open quick add, the full transaction form, or the command palette. */
export interface ShellApi {
  me: MeDTO;
  openQuickAdd: (text?: string) => void;
  openTransaction: (txn?: TransactionDTO | null) => void;
  openPalette: () => void;
}

export const ShellContext = React.createContext<ShellApi | null>(null);

export function useShell(): ShellApi {
  const ctx = React.useContext(ShellContext);
  if (!ctx) throw new Error("useShell must be used inside AppShell");
  return ctx;
}

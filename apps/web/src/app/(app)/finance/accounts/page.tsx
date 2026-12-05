import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountsView } from "./view";

export const metadata: Metadata = { title: "Accounts" };

export default function Page() {
  return (
    <Suspense>
      <AccountsView />
    </Suspense>
  );
}

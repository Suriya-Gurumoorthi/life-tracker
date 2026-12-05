import type { Metadata } from "next";
import { Suspense } from "react";
import { BudgetsView } from "./view";

export const metadata: Metadata = { title: "Budgets" };

export default function Page() {
  return (
    <Suspense>
      <BudgetsView />
    </Suspense>
  );
}

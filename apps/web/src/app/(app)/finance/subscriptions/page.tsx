import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionsView } from "./view";

export const metadata: Metadata = { title: "Bills & subscriptions" };

export default function Page() {
  return (
    <Suspense>
      <SubscriptionsView />
    </Suspense>
  );
}

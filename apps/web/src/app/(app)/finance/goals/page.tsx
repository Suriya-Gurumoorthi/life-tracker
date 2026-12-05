import type { Metadata } from "next";
import { Suspense } from "react";
import { GoalsView } from "./view";

export const metadata: Metadata = { title: "Goals" };

export default function Page() {
  return (
    <Suspense>
      <GoalsView />
    </Suspense>
  );
}

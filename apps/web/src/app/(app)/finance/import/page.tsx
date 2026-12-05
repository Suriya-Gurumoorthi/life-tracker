import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportView } from "./view";

export const metadata: Metadata = { title: "Import statement" };

export default function Page() {
  return (
    <Suspense>
      <ImportView />
    </Suspense>
  );
}

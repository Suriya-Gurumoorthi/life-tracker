import type { Metadata } from "next";
import { Suspense } from "react";
import { HabitDetailView } from "./view";

export const metadata: Metadata = { title: "Habit" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <HabitDetailView id={id} />
    </Suspense>
  );
}

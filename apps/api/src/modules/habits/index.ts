import { MODULES } from "@life/core";
import type { ApiModule } from "../types";
import { habitRoutes } from "./routes";
import { exportHabits, habitsAssistantContext } from "./service";
import { habitTools } from "./tools";

export { habitNotifications } from "./service";
export { loadHabitDemo } from "./demo";

export const habitsModule: ApiModule = {
  manifest: MODULES.find((m) => m.key === "habits")!,
  routes: habitRoutes,
  tools: habitTools,
  assistantContext: habitsAssistantContext,
  exportData: exportHabits,
};

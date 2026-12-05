import { eq } from "drizzle-orm";
import { payCycleFor, todayIn, type PayCycle } from "@life/core";
import { db, schema, type Executor } from "./db";

export type UserSettings = typeof schema.userSettings.$inferSelect;

export async function getSettings(userId: string, exec: Executor = db): Promise<UserSettings> {
  const [row] = await exec.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId));
  if (row) return row;
  const [created] = await exec.insert(schema.userSettings).values({ userId }).onConflictDoNothing().returning();
  if (created) return created;
  const [again] = await exec.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId));
  return again!;
}

export interface UserClock {
  settings: UserSettings;
  today: string;
  cycle: PayCycle;
}

/** The user's "now": today in their time zone and the current pay cycle. */
export async function userClock(userId: string): Promise<UserClock> {
  const settings = await getSettings(userId);
  const today = todayIn(settings.timeZone);
  return { settings, today, cycle: payCycleFor(today, settings.paydayOfMonth) };
}

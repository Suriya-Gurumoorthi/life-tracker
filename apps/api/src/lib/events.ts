/**
 * Writes to the shared life-event timeline. Every module records what
 * happened here; it is the audit trail and the source for undo and the
 * cross-module timeline.
 */
import { schema, type Executor } from "./db";

export interface RecordEventInput {
  userId: string;
  module: string;
  kind: string;
  subjectId?: string | null;
  payload?: Record<string, unknown>;
  source?: string;
  occurredAt?: Date;
}

export async function recordEvent(exec: Executor, e: RecordEventInput): Promise<void> {
  await exec.insert(schema.lifeEvent).values({
    userId: e.userId,
    module: e.module,
    kind: e.kind,
    subjectId: e.subjectId ?? null,
    payload: e.payload ?? {},
    source: e.source ?? "app",
    occurredAt: e.occurredAt ?? new Date(),
  });
}

export async function recordEvents(exec: Executor, events: RecordEventInput[]): Promise<void> {
  if (!events.length) return;
  for (let i = 0; i < events.length; i += 500) {
    await exec.insert(schema.lifeEvent).values(
      events.slice(i, i + 500).map((e) => ({
        userId: e.userId,
        module: e.module,
        kind: e.kind,
        subjectId: e.subjectId ?? null,
        payload: e.payload ?? {},
        source: e.source ?? "app",
        occurredAt: e.occurredAt ?? new Date(),
      })),
    );
  }
}

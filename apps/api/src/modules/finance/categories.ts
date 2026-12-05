import { and, asc, eq } from "drizzle-orm";
import { CATEGORY_GROUP_ORDER, CATEGORY_PRESETS, type CategoryDTO } from "@life/core/finance";
import { db, schema, type Executor } from "../../lib/db";

export type CategoryRow = typeof schema.finCategory.$inferSelect;

export async function seedCategories(userId: string, exec: Executor = db): Promise<void> {
  await exec
    .insert(schema.finCategory)
    .values(
      CATEGORY_PRESETS.map((c) => ({
        userId,
        slug: c.slug,
        name: c.name,
        group: c.group,
        kind: c.kind,
        icon: c.icon,
        excludeFromSpending: Boolean(c.excludeFromSpending),
        sort: CATEGORY_GROUP_ORDER.indexOf(c.group) * 100 + CATEGORY_PRESETS.indexOf(c),
      })),
    )
    .onConflictDoNothing();
}

export async function listCategories(userId: string, exec: Executor = db): Promise<CategoryRow[]> {
  const rows = await exec.select().from(schema.finCategory).where(eq(schema.finCategory.userId, userId)).orderBy(asc(schema.finCategory.sort), asc(schema.finCategory.name));
  if (rows.length) return rows;
  await seedCategories(userId, exec);
  return exec.select().from(schema.finCategory).where(eq(schema.finCategory.userId, userId)).orderBy(asc(schema.finCategory.sort));
}

export function toCategoryDTO(c: CategoryRow): CategoryDTO {
  return { id: c.id, slug: c.slug, name: c.name, group: c.group, kind: c.kind, icon: c.icon, excludeFromSpending: c.excludeFromSpending, hidden: c.hidden };
}

export async function categoryBySlug(userId: string, slug: string, exec: Executor = db): Promise<CategoryRow | undefined> {
  const [row] = await exec.select().from(schema.finCategory).where(and(eq(schema.finCategory.userId, userId), eq(schema.finCategory.slug, slug)));
  return row;
}

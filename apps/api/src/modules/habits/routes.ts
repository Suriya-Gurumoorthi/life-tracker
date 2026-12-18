import { Hono } from "hono";
import { z } from "zod";
import { checkinRequest, habitCreate, habitReorder, habitUpdate } from "@life/core/habits";
import { body, parse } from "../../lib/http";
import type { AppEnv } from "../types";
import { hasHabitDemo, loadHabitDemo, removeHabitDemo } from "./demo";
import { createHabit, deleteHabit, getHabitDetail, listHabits, pauseHabit, reorderHabits, resumeHabit, setCheckin, updateHabit } from "./service";

const uuid = z.string().uuid();
const id = (c: { req: { param: (k: string) => string } }) => parse(uuid, c.req.param("id"));

export const habitRoutes = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await listHabits(c.get("user").id, c.req.query("archived") === "1")))
  .post("/", async (c) => c.json(await createHabit(c.get("user").id, await body(c, habitCreate)), 201))
  .put("/reorder", async (c) => {
    await reorderHabits(c.get("user").id, (await body(c, habitReorder)).ids);
    return c.json({ ok: true });
  })
  .get("/demo", async (c) => c.json({ loaded: await hasHabitDemo(c.get("user").id) }))
  .post("/demo", async (c) => c.json(await loadHabitDemo(c.get("user").id), 201))
  .delete("/demo", async (c) => {
    await removeHabitDemo(c.get("user").id);
    return c.json({ ok: true });
  })
  .get("/:id", async (c) => c.json(await getHabitDetail(c.get("user").id, id(c))))
  .patch("/:id", async (c) => c.json(await updateHabit(c.get("user").id, id(c), await body(c, habitUpdate))))
  .delete("/:id", async (c) => {
    await deleteHabit(c.get("user").id, id(c));
    return c.json({ ok: true });
  })
  .post("/:id/checkin", async (c) => c.json(await setCheckin(c.get("user").id, id(c), await body(c, checkinRequest))))
  .post("/:id/pause", async (c) => c.json(await pauseHabit(c.get("user").id, id(c))))
  .post("/:id/resume", async (c) => c.json(await resumeHabit(c.get("user").id, id(c))));

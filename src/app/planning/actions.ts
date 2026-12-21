"use server";
import { revalidatePath } from "next/cache";
import { preview, type ShiftRequest, type Exceptions } from "@/lib/calendar";
import { schedule } from "./data";
export async function moveDay(req: ShiftRequest, shown: string) {
  const { db, today, plans, visits, saved } = await schedule();
  const plan = plans.find((p) => p.id === req.routine);
  if (!plan || typeof req.undo !== "boolean" || typeof req.rest !== "boolean") return null;
  const old = saved.find((r) => r.routine_id === plan.id);
  const result = preview(plan, old, visits, today, req);
  if (
    !result.changes ||
    JSON.stringify(result.changes.map((c) => [c.day, c.from, c.old, c.date, c.name])) !== shown
  )
    return null;
  const record: Exceptions = {
    routine_id: plan.id,
    revision: crypto.randomUUID(),
    moves: result.after,
    previous: req.undo ? null : result.before,
  };
  const table = db.from("routine_calendar");
  const query = old
    ? table.update(record).eq("routine_id", plan.id).eq("revision", old.revision)
    : table.insert(record);
  const { data, error } = await query.select("revision").single();
  if (error || data?.revision !== record.revision) return null;
  revalidatePath("/dashboard");
  revalidatePath("/planning");
  return record;
}

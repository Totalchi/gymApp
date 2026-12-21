"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { starter, starterTitle, type Preferences } from "@/lib/starter";
import { getLang } from "@/lib/serverLang";
import { validProgram, type Week, compareTargets, type Snapshot } from "@/lib/program";
import { allPages } from "@/lib/pages";

async function owner() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new Error("Please sign in");
  return { db, user };
}
export async function makeStarter(id: string, p: Preferences) {
  const { db } = await owner();
  const { data, error } = await db.rpc("create_starter_plan", {
    p_id: id,
    p_name: starterTitle(p, (await getLang()) === "en"),
    p_days: starter(p),
  });
  if (error || data !== id) return false;
  revalidatePath("/dashboard");
  return true;
}
export async function saveProgram(
  id: string,
  start: string,
  weeks: Week[],
  revision: string | null,
) {
  const { db, user } = await owner();
  if (!validProgram(start, weeks)) return null;
  const { data: plan } = await db
    .from("routines")
    .select("id,routine_days(routine_exercises(id,exercise_id))")
    .eq("user_id", user.id)
    .eq("id", id)
    .single();
  if (!plan) return null;
  const available = new Map(
    plan.routine_days.flatMap((d) =>
      d.routine_exercises.map((e) => [e.id, e.exercise_id] as const),
    ),
  );
  if (weeks.some((w) => Object.entries(w).some(([key, v]) => available.get(key) !== v.exercise_id)))
    return null;
  const payload = { routine_id: id, start_day: start, weeks, revision: crypto.randomUUID() };
  const request = revision
    ? db.from("routine_programs").update(payload).eq("revision", revision).eq("routine_id", id)
    : db.from("routine_programs").insert(payload);
  const { data, error } = await request.select("revision").single();
  if (error || !data) return null;
  revalidatePath("/routines/" + id);
  revalidatePath("/dashboard");
  return data.revision as string;
}
export async function acceptChanges(session: string, keys: string[]) {
  const { db, user } = await owner();
  const { data: work } = await db
    .from("workout_sessions")
    .select("id,routine_id,workout_targets(plan)")
    .eq("user_id", user.id)
    .eq("id", session)
    .not("completed_at", "is", null)
    .single();
  const snapshot = (work?.workout_targets as unknown as { plan?: Snapshot })?.plan;
  if (!snapshot || !work?.routine_id || !keys.length) return false;
  const rows = await allPages((from, to) =>
    db
      .from("workout_sets")
      .select("exercise_id,weight,reps,set_type,unilateral,measurement")
      .eq("session_id", session)
      .eq("completed", true)
      .order("id")
      .range(from, to),
  );
  const choices = compareTargets(snapshot, rows).changes.filter(
    (c) => c.canApply && keys.includes(c.id + ":" + c.field + ":" + c.actual),
  );
  if (choices.length !== keys.length) return false;
  const { error } = await db.rpc("apply_training_changes", {
    p_session: session,
    p_changes: choices.map(({ id, field, actual }) => ({ id, field, actual })),
  });
  if (error) return false;
  revalidatePath("/routines/" + work.routine_id);
  revalidatePath("/dashboard");
  return true;
}

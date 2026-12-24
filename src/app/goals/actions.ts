"use server";
import { unitLabel, toKg } from "@/lib/units";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function addGoal(formData: FormData) {
  const { supabase, user } = await requireUser();
  const kind = String(formData.get("kind") ?? "");
  if (!["bodyweight", "lift", "weekly", "reps", "load_reps"].includes(kind)) return false;
  const target = Number(String(formData.get("target") ?? "").replace(",", "."));
  const count = kind === "weekly" || kind === "reps";
  if (
    !Number.isFinite(target) ||
    target <= 0 ||
    (count && (!Number.isInteger(target) || target > 999))
  )
    return false;
  const targetReps = kind === "load_reps" ? Number(formData.get("target_reps")) : null;
  if (targetReps !== null && (!Number.isInteger(targetReps) || targetReps < 1 || targetReps > 999))
    return false;
  const byLift = kind !== "weekly" && kind !== "bodyweight";
  const exerciseId = byLift ? String(formData.get("exercise_id") ?? "").trim() : null;
  if (byLift && !exerciseId) return false;
  const unit = unitLabel(formData.get("unit"));
  const { data } = await supabase
    .from("goals")
    .insert({
      user_id: user.id,
      kind,
      exercise_id: exerciseId,
      input_unit: count ? null : unit,
      target: count ? target : toKg(target, unit),
      target_reps: targetReps,
    })
    .select("*")
    .single()
    .throwOnError();
  revalidatePath("/goals");
  return data;
}

export async function deleteGoal(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id"));
  await supabase.from("goals").delete().eq("id", id);
  revalidatePath("/goals");
}

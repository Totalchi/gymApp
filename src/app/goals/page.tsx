import { redirect } from "next/navigation";
import { isStandard, type Measurement } from "@/lib/measurement";
import { weeklyCount, type TargetRow } from "@/lib/targets";
import { gymDay } from "@/lib/training";

import { allPages } from "@/lib/pages";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { GoalForm } from "@/components/GoalForm";

import { getT } from "@/lib/serverLang";

import { estimateOneRepMax } from "@/lib/rir";
import type { Goal } from "@/lib/types";

export default async function GoalsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { t } = await getT();

  const goals = (await allPages((from, to) =>
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  )) as Goal[];

  // Huidig lichaamsgewicht.
  const { data: bw } = await supabase
    .from("body_metrics")
    .select("weight")
    .eq("user_id", user.id)
    .not("weight", "is", null)
    .order("measured_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const currentBw = bw?.weight ?? null;

  // Beste geschat 1RM per gelogde oefening.
  const setsData = await allPages((from, to) =>
    supabase
      .from("workout_sets")
      .select(
        "session_id,exercise_id, exercise_name, weight, reps, rir, set_type,measurement,session:workout_sessions!inner(performed_at,user_id,completed_at)",
      )
      .eq("session.user_id", user.id)
      .eq("completed", true)
      .not("session.completed_at", "is", null)
      .order("id")
      .range(from, to),
  );
  const loads: Record<string, Record<number, number>> = Object.create(null);
  const best1rm: Record<string, number> = {};
  const nameById: Record<string, string> = {};
  for (const s of (setsData ?? []) as (Measurement & {
    exercise_id: string;
    exercise_name: string | null;
    weight: number | null;
    reps: number | null;
    rir: number | null;
    set_type: string;
  })[]) {
    if (!isStandard(s) || !s.reps || s.set_type === "warmup") continue;
    if (s.exercise_name) nameById[s.exercise_id] = s.exercise_name;
    // Send only the best weight per rep count, never the full session history.
    const byRep = (loads[s.exercise_id] ??= {});
    byRep[s.reps] = Math.max(byRep[s.reps] ?? 0, s.weight ?? 0);
    if (!s.weight) continue;
    const e1 = estimateOneRepMax(s.weight, s.reps, s.rir ?? 0);
    best1rm[s.exercise_id] = Math.max(best1rm[s.exercise_id] ?? 0, e1);
    if (s.exercise_name) nameById[s.exercise_id] = s.exercise_name;
  }
  const loggedExercises = Object.keys(nameById)
    .map((id) => ({ id, name: nameById[id] }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Namen voor doel-oefeningen die nog niet in de logs zaten.
  const missingIds = goals
    .filter((g) => g.exercise_id && !nameById[g.exercise_id])
    .map((g) => g.exercise_id as string);
  if (missingIds.length) {
    const { data: ex } = await supabase.from("exercises").select("id, name").in("id", missingIds);
    for (const e of ex ?? []) nameById[e.id as string] = e.name as string;
  }

  const targetRows = setsData as unknown as TargetRow[];
  const weekly = weeklyCount(targetRows, gymDay(new Date()));
  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="mb-1 text-3xl font-bold">{t("goals.title")}</h1>
        <p className="mb-6 text-muted">{t("goals.subtitle")}</p>

        <GoalForm
          key={user.id}
          exercises={loggedExercises}
          initial={goals}
          currentBw={currentBw}
          weekly={weekly}
          best1rm={best1rm}
          nameById={nameById}
          loads={{ ...loads }}
        />
      </main>
    </>
  );
}

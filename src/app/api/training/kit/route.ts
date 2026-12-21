import { measureFields } from "@/lib/measurement";
import { fromKg } from "@/lib/units";
import { createClient } from "@/lib/supabase/server";
import { getLang, getUnit } from "@/lib/serverLang";
import type { Exercise } from "@/lib/types";
import type { Kit, Plan } from "@/lib/offlineTraining";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response(null, { status: 401 });
  async function catalog() {
    const list: Exercise[] = [];
    for (let i = 0; ; i += 900) {
      const { data } = await supabase
        .from("exercises")
        .select(
          "id,name,category,level,mechanic,force,equipment,primary_muscles,secondary_muscles,instructions",
        )
        .or("owner_id.is.null,owner_id.eq." + user!.id)
        .order("name")
        .order("id")
        .range(i, i + 899)
        .throwOnError();
      list.push(...data.map((ex) => ({ ...ex, image_urls: [] })));
      if (data.length < 900) return list;
    }
  }
  const [exercises, routines, favorites, recent, lang, unit] = await Promise.all([
    catalog(),
    supabase
      .from("routines")
      .select(
        "id,name,routine_programs(start_day,weeks,revision),routine_days(id,name,weekday,day_type,day_order,routine_exercises(id,use_target_weight,exercise_id,position,sets,warmup_sets,reps,reps_max,rest,weight,one_rep_max,rir,superset_group,notes,unilateral))",
      )
      .eq("user_id", user.id)
      .order("position")
      .throwOnError(),
    supabase.from("exercise_favorites").select("exercise_id").eq("user_id", user.id),
    supabase
      .from("workout_sessions")
      .select(
        "performed_at,workout_sets(exercise_id,weight,reps,set_number,set_type,completed,measurement,elapsed_s,distance_m,left_reps,right_reps)",
      )
      .eq("user_id", user.id)
      .not("completed_at", "is", null)
      .order("performed_at", { ascending: false })
      .limit(30),
    getLang(),
    getUnit(),
  ]);
  if (!exercises.length) return new Response(null, { status: 503 });
  const plans: Plan[] = [];
  for (const routine of routines.data) {
    for (const day of routine.routine_days.sort((a, b) => a.day_order - b.day_order)) {
      if (day.day_type === "rest") continue;
      plans.push({
        id: day.id,
        name: day.name,
        weekday: day.weekday,
        routineId: routine.id,
        program: routine.routine_programs as unknown as Plan["program"],
        routine: routine.name,
        entries: (day.routine_exercises ?? [])
          .map((e) => ({
            ...e,
            kg: e.weight,
            maxKg: e.one_rep_max,
            weight: fromKg(e.weight, unit),
            one_rep_max: fromKg(e.one_rep_max, unit),
          }))
          .sort((a, b) => a.position - b.position),
      });
    }
  }
  const previous: Kit["previous"] = Object.create(null);
  for (const session of recent.data ?? []) {
    const byId: Kit["previous"] = Object.create(null);
    for (const s of (session.workout_sets ?? []).sort((a, b) => a.set_number - b.set_number)) {
      if (!s.completed || s.set_type === "warmup" || previous[s.exercise_id]) continue;
      (byId[s.exercise_id] ??= []).push({
        ...measureFields(s),
        kg: s.weight,
        weight: fromKg(s.weight, unit),
        reps: s.reps,
      });
    }
    Object.assign(previous, byId);
  }
  const kit: Kit = {
    owner: user.id,
    exercises,
    plans,
    previous,
    updated: Date.now(),
    lang,
    unit,
    favorites: favorites.data?.map((f) => f.exercise_id) ?? [],
  };
  return Response.json(kit, { headers: { "Cache-Control": "private, no-store" } });
}

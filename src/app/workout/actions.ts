"use server";
import { lastSessionSets } from "@/lib/lastSession";
import { justStarted, type OpenWorkout } from "@/lib/openWorkouts";
import { gymDay } from "@/lib/training";
import { resolveWeek, snapshot } from "@/lib/program";
import { measureFields, isStandard, type Measurement } from "@/lib/measurement";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { validPerformedSet } from "@/lib/training";
import { recordPRs } from "@/lib/workoutRecords";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

/**
 * Eén training tegelijk. Loopt er al een, dan kiest de gebruiker op /start/open;
 * die pagina stuurt de weg te gooien trainingen mee als "discard".
 */
async function guardOpenWorkout(
  { supabase, user }: Awaited<ReturnType<typeof requireUser>>,
  form: FormData,
  kind: "day" | "free" | "repeat",
  day: { id: string | null; name: string | null },
) {
  const discard = form.getAll("discard").map(String).filter(Boolean);
  const { data } = await supabase
    .from("workout_sessions")
    .select("id,day_id,day_name,performed_at,workout_sets(completed)")
    .eq("user_id", user.id)
    .is("completed_at", null)
    .order("performed_at", { ascending: false })
    .throwOnError();
  const open = ((data ?? []) as OpenWorkout[]).filter((s) => !discard.includes(s.id));
  if (!open.length)
    // Pas weggooien als de nieuwe training echt bestaat.
    return async () => {
      if (discard.length)
        await supabase
          .from("workout_sessions")
          .delete()
          .eq("user_id", user.id)
          .is("completed_at", null)
          .in("id", discard)
          .throwOnError();
    };
  const same = justStarted(open, day.id, day.name);
  if (same) redirect("/workout/" + same.id);
  const query = new URLSearchParams({ kind });
  for (const name of ["routine_id", "day_id", "day_name", "id"]) {
    const value = form.get(name);
    if (typeof value === "string") query.set(name, value);
  }
  redirect("/start/open?" + query);
}

/**
 * Herhaal een eerdere workout: maak een nieuwe sessie met dezelfde oefeningen
 * en sets (als doel; nog niet afgevinkt).
 */
export async function repeatWorkout(formData: FormData) {
  const auth = await requireUser();
  const { supabase, user } = auth;
  const sourceId = String(formData.get("id"));

  const { data: src } = await supabase
    .from("workout_sessions")
    .select("routine_id, day_id, day_name")
    .eq("id", sourceId)
    .eq("user_id", user.id)
    .single();
  if (!src) return;
  const clearOld = await guardOpenWorkout(auth, formData, "repeat", {
    id: src.day_id,
    name: src.day_name,
  });

  const { data: srcSets } = await supabase
    .from("workout_sets")
    .select(
      "exercise_id, exercise_name, set_number, measurement,elapsed_s,distance_m,left_reps,right_reps, reps, weight,input_unit, one_rep_max, rir, set_type, unilateral, position",
    )
    .eq("session_id", sourceId)
    .eq("completed", true)
    .order("position")
    .order("set_number")
    .throwOnError();

  const { data: session } = await supabase
    .from("workout_sessions")
    .insert({
      user_id: user.id,
      routine_id: src.routine_id,
      day_id: src.day_id,
      day_name: src.day_name,
    })
    .select("id")
    .single();
  if (!session) return;

  const rows = (srcSets ?? []).map((s) => ({
    session_id: session.id,
    exercise_id: s.exercise_id,
    exercise_name: s.exercise_name,
    set_number: s.set_number,
    ...measureFields(s),
    reps: s.reps,
    weight: s.weight,
    one_rep_max: s.one_rep_max,
    rir: null,
    input_unit: null,
    set_type: s.set_type ?? "normal",
    completed: false,
    unilateral: (s as { unilateral?: boolean }).unilateral ?? false,
    position: (s as { position?: number }).position ?? 0,
  }));
  if (rows.length) await supabase.from("workout_sets").insert(rows).throwOnError();

  await clearOld();
  redirect(`/workout/${session.id}`);
}

/**
 * Start een lege workout zonder schema: maakt een sessie zonder geplande sets,
 * waarna je vrij oefeningen kunt toevoegen en loggen (Hevy-stijl).
 */
export async function startEmptyWorkout(formData: FormData) {
  const auth = await requireUser();
  const { supabase, user } = auth;
  const dayName = String(formData.get("day_name") || "").trim() || "Snelle workout";
  const clearOld = await guardOpenWorkout(auth, formData, "free", { id: null, name: dayName });

  const { data: session, error } = await supabase
    .from("workout_sessions")
    .insert({ user_id: user.id, day_name: dayName })
    .select("id")
    .single();

  if (error || !session) throw new Error(error?.message ?? "Sessie mislukt");
  await clearOld();
  redirect(`/workout/${session.id}`);
}

/**
 * Start een workout vanuit een dag: maakt een sessie aan en vult alvast de
 * geplande sets in (vanuit het schema). Daarna kun je de echte waarden loggen.
 */
export async function startWorkout(formData: FormData) {
  const auth = await requireUser();
  const { supabase, user } = auth;
  const routineId = String(formData.get("routine_id"));
  const dayId = String(formData.get("day_id"));
  const clearOld = await guardOpenWorkout(auth, formData, "day", { id: dayId, name: null });
  const started = new Date().toISOString();
  const day = gymDay(started);
  // Geplande oefeningen ophalen en omzetten naar gelogde sets.
  const [{ data: program }, { data: planned }] = await Promise.all([
    supabase
      .from("routine_programs")
      .select("revision,start_day,weeks")
      .eq("routine_id", routineId)
      .maybeSingle()
      .throwOnError(),
    supabase
      .from("routine_exercises")
      .select(
        "id,exercise_id, sets, reps,reps_max,use_target_weight, weight, one_rep_max, rir, position, unilateral, warmup_sets, exercise:exercises(name)",
      )
      .eq("day_id", dayId)
      .order("position")
      .throwOnError(),
  ]);

  // Wat deed je VORIGE keer per oefening? Die waarden vullen we vast in zodat
  // je meteen weet waar te starten (jouw eigen meest recente sessie per oefening).
  const exerciseIds = [...new Set((planned ?? []).map((p) => p.exercise_id))];
  const prevByExSet: Record<
    string,
    Record<
      number,
      Measurement & {
        weight: number | null;
        reps: number | null;
        one_rep_max: number | null;
      }
    >
  > = {};
  type PrevRow = Measurement & {
    exercise_id: string;
    set_number: number;
    weight: number | null;
    reps: number | null;
    one_rep_max: number | null;
    set_type: string | null;
  };
  const latest = await lastSessionSets<PrevRow>(
    supabase,
    user.id,
    exerciseIds,
    "exercise_id,set_number,measurement,elapsed_s,distance_m,left_reps,right_reps,weight,reps,one_rep_max,set_type",
  );
  for (const [exerciseId, sets] of Object.entries(latest)) {
    // Tel alleen werksets (warmups vorige keer verschuiven de nummering niet).
    sets
      .filter((r) => r.set_type !== "warmup")
      .forEach((r, i) => {
        (prevByExSet[exerciseId] ??= {})[i + 1] = {
          ...measureFields(r),
          weight: r.weight,
          reps: r.reps,
          one_rep_max: r.one_rep_max,
        };
      });
  }

  const rows: Array<Record<string, unknown>> = [];
  for (const item of planned ?? []) {
    const pe = resolveWeek(item, program, day);
    const exercise = pe.exercise as unknown as { name?: string } | null;
    const setCount = Math.max(1, pe.sets ?? 1);
    const first = prevByExSet[pe.exercise_id]?.[1];
    const warmups =
      first && !isStandard(first)
        ? 0
        : Math.max(0, (pe as { warmup_sets?: number }).warmup_sets ?? 0);
    const unilateral = (pe as { unilateral?: boolean }).unilateral ?? false;
    let setNo = 0;

    // Geplande warmup-sets eerst (op ~50% van het werkgewicht).
    const firstWorkWeight = pe.use_target_weight
      ? pe.weight
      : (prevByExSet[pe.exercise_id]?.[1]?.weight ?? pe.weight ?? null);
    const warmWeight = firstWorkWeight ? Math.round(firstWorkWeight * 0.5 * 2) / 2 : null;
    for (let w = 0; w < warmups; w++) {
      rows.push({
        exercise_id: pe.exercise_id,
        exercise_name: exercise?.name ?? null,
        set_number: ++setNo,
        reps: null,
        weight: warmWeight,
        one_rep_max: null,
        rir: null,
        set_type: "warmup",
        completed: false,
        ...measureFields(),
        unilateral,
        position: pe.position ?? 0,
      });
    }

    for (let i = 1; i <= setCount; i++) {
      // Explicit targets take priority only for regular sets.
      const prevSet = prevByExSet[pe.exercise_id]?.[i];
      const mode = prevSet ?? first;
      const measured = !!mode && !isStandard(mode);
      const weight =
        pe.use_target_weight && !measured
          ? pe.weight
          : (prevSet?.weight ?? (measured ? null : (pe.weight ?? null)));
      // Reps NIET voorinvullen vanuit het schema-doel (dat is een bereik, bv 8-10);
      // alleen je werkelijke reps van vorige keer. Het doel toont als placeholder.
      const reps = prevSet?.reps ?? null;
      const oneRm = measured ? null : (prevSet?.one_rep_max ?? pe.one_rep_max ?? null);
      const rir = null;
      rows.push({
        exercise_id: pe.exercise_id,
        exercise_name: exercise?.name ?? null,
        set_number: ++setNo,
        ...measureFields(mode),
        reps: prevSet?.reps ?? (measured ? (mode?.reps ?? null) : reps),
        weight: weight ?? (measured ? (mode?.weight ?? null) : null),
        one_rep_max: oneRm,
        rir,
        set_type: "normal",
        completed: false,
        unilateral: measured ? false : unilateral,
        position: pe.position ?? 0,
      });
    }
  }

  const targets = snapshot(
    planned.map((e) => ({
      ...e,
      name: (e.exercise as unknown as { name: string } | null)?.name ?? e.exercise_id,
    })),
    program,
    day,
  );
  const { data: id } = await supabase
    .rpc("begin_program_session", {
      p_day: dayId,
      p_routine: routineId,
      p_started: started,
      p_targets: targets,
      p_sets: rows,
    })
    .throwOnError();
  if (!id) throw Error("Workout unavailable");
  await clearOld();
  redirect("/workout/" + id);
}

interface SetInput extends Measurement {
  exercise_id: string;
  exercise_name: string | null;
  set_number: number;
  reps: number | null;
  weight: number | null;
  one_rep_max: number | null;
  rir?: number | null;
  input_unit?: "kg" | "lb" | null;
  set_type?: string;
  completed?: boolean;
  unilateral?: boolean;
  position?: number;
}

// Prefer the transactional function. Older installations can still log
// without a migration. Only fall back on PostgREST's missing-function code.
async function persist(
  sessionId: string,
  sets: SetInput[],
  notes: string,
  finish: boolean,
  seconds: number | null,
  edit: boolean,
) {
  const { supabase, user } = await requireUser();
  const rows = sets.map((s) => ({
    session_id: sessionId,
    exercise_id: s.exercise_id,
    exercise_name: s.exercise_name,
    set_number: s.set_number,
    ...measureFields(s),
    reps: s.reps,
    weight: s.weight,
    one_rep_max: s.one_rep_max,
    rir: s.rir ?? null,
    input_unit: s.input_unit ?? null,
    set_type: s.set_type ?? "normal",
    completed: s.completed ?? false,
    unilateral: s.unilateral ?? false,
    position: s.position ?? 0,
  }));
  const detail = notes.trim() || null;
  const { error } = await supabase.rpc("store_training", {
    p_session: sessionId,
    p_sets: rows,
    p_notes: detail,
    p_seconds: seconds,
    p_finish: finish,
    p_edit: edit,
  });
  if (error?.code === "PGRST202") {
    const { data: session } = await supabase
      .from("workout_sessions")
      .select("completed_at, workout_sets(id)")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .single()
      .throwOnError();
    if (!session || Boolean(session.completed_at) !== edit) throw new Error("Session changed");
    const ids = session.workout_sets.map((s) => s.id);
    // Reuse existing ids. Never clear a session before the replacement rows succeed.
    if (rows.length)
      await supabase
        .from("workout_sets")
        .upsert(rows.map((row, i) => ({ ...row, id: ids[i] ?? crypto.randomUUID() })))
        .throwOnError();
    if (ids.length > rows.length)
      await supabase
        .from("workout_sets")
        .delete()
        .eq("session_id", sessionId)
        .in("id", ids.slice(rows.length))
        .throwOnError();
    let update = supabase
      .from("workout_sessions")
      .update({
        notes: detail,
        ...(finish && !edit
          ? {
              duration_seconds: seconds,
              completed_at: new Date().toISOString(),
            }
          : {}),
      })
      .eq("id", sessionId)
      .eq("user_id", user.id);
    if (!edit) update = update.is("completed_at", null);
    await update.select("id").single().throwOnError();
  } else if (error) throw new Error(error.message);
  return { supabase, user, rows };
}

export async function autosaveWorkout(sessionId: string, sets: SetInput[], notes: string) {
  await persist(sessionId, sets, notes, false, null, false);
}

export async function saveWorkout(
  sessionId: string,
  input: SetInput[],
  notes: string,
  seconds: number,
  edit = false,
) {
  if (!Number.isSafeInteger(seconds) || seconds < 0) throw new Error("Invalid duration");
  const performed = input.filter((s) => s.completed);
  if (!performed.length || !performed.every(validPerformedSet)) throw new Error("Invalid set");
  const {
    supabase,
    user,
    rows: sets,
  } = await persist(sessionId, performed, notes, true, seconds, edit);
  if (!edit) await recordPRs(supabase, user, sessionId, sets);
  revalidatePath("/history");
  revalidatePath("/progress");
  revalidatePath("/dashboard");
  revalidatePath("/stats");
}

export async function deleteSession(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id"));
  await supabase.from("workout_sessions").delete().eq("id", id);
  revalidatePath("/history");
  revalidatePath("/dashboard");
}

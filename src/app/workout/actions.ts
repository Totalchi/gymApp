"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { validPerformedSet } from "@/lib/training";
import { computeRir, estimateOneRepMax } from "@/lib/rir";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

/**
 * Herhaal een eerdere workout: maak een nieuwe sessie met dezelfde oefeningen
 * en sets (als doel; nog niet afgevinkt).
 */
export async function repeatWorkout(formData: FormData) {
  const { supabase, user } = await requireUser();
  const sourceId = String(formData.get("id"));

  const { data: src } = await supabase
    .from("workout_sessions")
    .select("routine_id, day_id, day_name")
    .eq("id", sourceId)
    .eq("user_id", user.id)
    .single();
  if (!src) return;

  const { data: srcSets } = await supabase
    .from("workout_sets")
    .select(
      "exercise_id, exercise_name, set_number, reps, weight, one_rep_max, rir, set_type, unilateral, position",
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
    reps: s.reps,
    weight: s.weight,
    one_rep_max: s.one_rep_max,
    rir: s.rir,
    set_type: s.set_type ?? "normal",
    completed: false,
    unilateral: (s as { unilateral?: boolean }).unilateral ?? false,
    position: (s as { position?: number }).position ?? 0,
  }));
  if (rows.length) await supabase.from("workout_sets").insert(rows).throwOnError();

  redirect(`/workout/${session.id}`);
}

/**
 * Start een lege workout zonder schema: maakt een sessie zonder geplande sets,
 * waarna je vrij oefeningen kunt toevoegen en loggen (Hevy-stijl).
 */
export async function startEmptyWorkout(formData: FormData) {
  const { supabase, user } = await requireUser();
  const dayName = String(formData.get("day_name") || "").trim() || "Snelle workout";

  const { data: session, error } = await supabase
    .from("workout_sessions")
    .insert({ user_id: user.id, day_name: dayName })
    .select("id")
    .single();

  if (error || !session) throw new Error(error?.message ?? "Sessie mislukt");
  redirect(`/workout/${session.id}`);
}

/**
 * Start een workout vanuit een dag: maakt een sessie aan en vult alvast de
 * geplande sets in (vanuit het schema). Daarna kun je de echte waarden loggen.
 */
export async function startWorkout(formData: FormData) {
  const { supabase, user } = await requireUser();
  const routineId = String(formData.get("routine_id"));
  const dayId = String(formData.get("day_id"));
  const dayName = String(formData.get("day_name") ?? "Workout");

  const { data: session, error } = await supabase
    .from("workout_sessions")
    .insert({
      user_id: user.id,
      routine_id: routineId,
      day_id: dayId,
      day_name: dayName,
    })
    .select("id")
    .single();

  if (error || !session) throw new Error(error?.message ?? "Sessie mislukt");

  // Geplande oefeningen ophalen en omzetten naar gelogde sets.
  const { data: planned } = await supabase
    .from("routine_exercises")
    .select(
      "exercise_id, sets, reps, weight, one_rep_max, rir, position, unilateral, warmup_sets, exercise:exercises(name)",
    )
    .eq("day_id", dayId)
    .order("position")
    .throwOnError();

  // Wat deed je VORIGE keer per oefening? Die waarden vullen we vast in zodat
  // je meteen weet waar te starten (jouw eigen meest recente sessie per oefening).
  const exerciseIds = [...new Set((planned ?? []).map((p) => p.exercise_id))];
  const prevByExSet: Record<
    string,
    Record<number, { weight: number | null; reps: number | null; one_rep_max: number | null }>
  > = {};
  if (exerciseIds.length) {
    // Server-side filteren op eigen, afgeronde sessies: RLS laat ook gedeelde
    // workouts van gevolgden door — die willen we hier niet én het scheelt
    // veel data over de lijn.
    const { data: prev } = await supabase
      .from("workout_sets")
      .select(
        "exercise_id, set_number, weight, reps, one_rep_max, set_type, session:workout_sessions!inner(user_id, performed_at, completed_at)",
      )
      .in("exercise_id", exerciseIds)
      .eq("session.user_id", user.id)
      .eq("completed", true)
      .not("session.completed_at", "is", null)
      .order("set_number");
    type PrevRow = {
      exercise_id: string;
      set_number: number;
      weight: number | null;
      reps: number | null;
      one_rep_max: number | null;
      set_type: string | null;
      session: { user_id: string; performed_at: string; completed_at: string | null } | null;
    };
    const latestTime: Record<string, string> = {};
    for (const r of (prev ?? []) as unknown as PrevRow[]) {
      if (!r.session || r.session.user_id !== user.id || !r.session.completed_at) continue;
      const t = r.session.performed_at;
      if (!latestTime[r.exercise_id] || t > latestTime[r.exercise_id]) {
        latestTime[r.exercise_id] = t;
      }
    }
    // Tel alleen werksets (warmups vorige keer verschuiven de nummering niet).
    const workingCounter: Record<string, number> = {};
    for (const r of (prev ?? []) as unknown as PrevRow[]) {
      if (!r.session || r.session.user_id !== user.id || !r.session.completed_at) continue;
      if (r.session.performed_at !== latestTime[r.exercise_id]) continue;
      if (r.set_type === "warmup") continue;
      const n = (workingCounter[r.exercise_id] = (workingCounter[r.exercise_id] ?? 0) + 1);
      (prevByExSet[r.exercise_id] ??= {})[n] = {
        weight: r.weight,
        reps: r.reps,
        one_rep_max: r.one_rep_max,
      };
    }
  }

  const rows: Array<Record<string, unknown>> = [];
  for (const pe of planned ?? []) {
    const exercise = pe.exercise as unknown as { name?: string } | null;
    const setCount = Math.max(1, pe.sets ?? 1);
    const warmups = Math.max(0, (pe as { warmup_sets?: number }).warmup_sets ?? 0);
    const unilateral = (pe as { unilateral?: boolean }).unilateral ?? false;
    let setNo = 0;

    // Geplande warmup-sets eerst (op ~50% van het werkgewicht).
    const firstWorkWeight = prevByExSet[pe.exercise_id]?.[1]?.weight ?? pe.weight ?? null;
    const warmWeight = firstWorkWeight ? Math.round(firstWorkWeight * 0.5 * 2) / 2 : null;
    for (let w = 0; w < warmups; w++) {
      rows.push({
        session_id: session.id,
        exercise_id: pe.exercise_id,
        exercise_name: exercise?.name ?? null,
        set_number: ++setNo,
        reps: null,
        weight: warmWeight,
        one_rep_max: null,
        rir: null,
        set_type: "warmup",
        completed: false,
        unilateral,
        position: pe.position ?? 0,
      });
    }

    for (let i = 1; i <= setCount; i++) {
      // Vorige keer heeft voorrang; anders de geplande waarde uit het schema.
      const prevSet = prevByExSet[pe.exercise_id]?.[i];
      const weight = prevSet?.weight ?? pe.weight ?? null;
      // Reps NIET voorinvullen vanuit het schema-doel (dat is een bereik, bv 8-10);
      // alleen je werkelijke reps van vorige keer. Het doel toont als placeholder.
      const reps = prevSet?.reps ?? null;
      const oneRm = prevSet?.one_rep_max ?? pe.one_rep_max ?? null;
      const rir =
        pe.rir != null
          ? pe.rir
          : weight && reps && oneRm
            ? (computeRir({
                weight,
                reps,
                oneRepMax: oneRm,
              })?.rir ?? null)
            : null;
      rows.push({
        session_id: session.id,
        exercise_id: pe.exercise_id,
        exercise_name: exercise?.name ?? null,
        set_number: ++setNo,
        reps,
        weight,
        one_rep_max: oneRm,
        rir,
        set_type: "normal",
        completed: false,
        unilateral,
        position: pe.position ?? 0,
      });
    }
  }

  if (rows.length > 0) {
    await supabase.from("workout_sets").insert(rows).throwOnError();
  }

  redirect(`/workout/${session.id}`);
}

interface SetInput {
  exercise_id: string;
  exercise_name: string | null;
  set_number: number;
  reps: number | null;
  weight: number | null;
  one_rep_max: number | null;
  rir?: number | null;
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
    reps: s.reps,
    weight: s.weight,
    one_rep_max: s.one_rep_max,
    rir:
      s.rir ??
      (finish && s.weight && s.reps && s.one_rep_max
        ? (computeRir({ weight: s.weight, reps: s.reps, oneRepMax: s.one_rep_max })?.rir ?? null)
        : null),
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
          ? { duration_seconds: seconds, completed_at: new Date().toISOString() }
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
  // PR-detectie: een nieuw geschat 1RM-record op een oefening → 🏆 melding.
  if (!edit)
    try {
      const sessionBest: Record<string, number> = {};
      const nameById: Record<string, string | null> = {};
      for (const s of sets) {
        if (s.set_type === "warmup") continue;
        const e = estimateOneRepMax(s.weight ?? 0, s.reps ?? 0, s.rir ?? 0);
        if (e > (sessionBest[s.exercise_id] ?? 0)) sessionBest[s.exercise_id] = e;
        nameById[s.exercise_id] = s.exercise_name;
      }
      const exIds = Object.keys(sessionBest);
      if (exIds.length) {
        const { data: prevSets } = await supabase
          .from("workout_sets")
          .select(
            "exercise_id, weight, reps, rir, set_type, session:workout_sessions!inner(user_id,completed_at)",
          )
          .in("exercise_id", exIds)
          .eq("session.user_id", user.id)
          .eq("completed", true)
          .not("session.completed_at", "is", null)
          .neq("session_id", sessionId);
        type PR = {
          rir: number | null;
          exercise_id: string;
          weight: number | null;
          reps: number | null;
          set_type: string | null;
          session: { user_id: string } | null;
        };
        const prevBest: Record<string, number> = {};
        for (const r of (prevSets ?? []) as unknown as PR[]) {
          if (!r.session || r.session.user_id !== user.id) continue;
          if (r.set_type === "warmup") continue;
          const e = estimateOneRepMax(r.weight ?? 0, r.reps ?? 0, r.rir ?? 0);
          if (e > (prevBest[r.exercise_id] ?? 0)) prevBest[r.exercise_id] = e;
        }
        const prNotifs = exIds
          .filter(
            (id) =>
              sessionBest[id] > 0 &&
              (prevBest[id] ?? 0) > 0 &&
              sessionBest[id] > prevBest[id] + 0.01,
          )
          .map((id) => ({
            user_id: user.id,
            actor_id: user.id,
            type: "pr",
            data: {
              exercise: nameById[id] ?? "oefening",
              e1rm: String(Math.round(sessionBest[id])),
              exerciseId: id,
            },
          }));
        if (prNotifs.length) {
          await supabase.from("notifications").insert(prNotifs);
          // Bewaar het aantal PR's op de sessie zodat de feed snel een 🏆-badge
          // kan tonen zonder per workout opnieuw te rekenen.
          await supabase
            .from("workout_sessions")
            .update({ pr_count: prNotifs.length })
            .eq("id", sessionId);
        }
      }
    } catch {}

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

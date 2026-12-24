import type { Note } from "@/lib/coaching";
import type { Snapshot } from "@/lib/program";
import { measureFields, isStandard } from "@/lib/measurement";
import { UnitProvider } from "@/components/UnitProvider";
import { getUnit } from "@/lib/serverLang";
import { fromKg } from "@/lib/units";
import { allPages } from "@/lib/pages";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

import { parseRestToSeconds } from "@/lib/rest";

import { WorkoutLogger, type LoggerInitialGroup } from "@/components/WorkoutLogger";
import type { WorkoutSet } from "@/lib/types";

export default async function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const unit = await getUnit();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: session } = await supabase
    .from("workout_sessions")
    .select(
      "id, day_name, notes, performed_at, day_id, completed_at, duration_seconds,workout_targets(plan)",
    )
    .eq("user_id", user.id)
    .eq("id", id)
    .single();
  if (!session) notFound();

  const { data: sets } = await supabase
    .from("workout_sets")
    .select("*")
    .eq("session_id", id)
    .order("position")
    .order("exercise_id")
    .order("set_number")
    .throwOnError();

  const { data: coachLinks } = await supabase
    .from("coach_clients")
    .select("id")
    .eq("client_id", user.id)
    .eq("status", "active");
  const tips = coachLinks?.length
    ? ((
        await supabase
          .from("coach_feedback")
          .select("*")
          .in(
            "relation_id",
            coachLinks.map((c) => c.id),
          )
          .order("created_at", { ascending: false })
          .limit(200)
      ).data ?? [])
    : [];
  const setRows = (sets ?? []) as WorkoutSet[];

  // Oefening-meta (naam + foto).
  const exerciseIds = [...new Set(setRows.map((s) => s.exercise_id))];
  const { data: exercises } = await supabase
    .from("exercises")
    .select("id, name, image_urls")
    .in("id", exerciseIds.length ? exerciseIds : ["__none__"]);
  const metaById = new Map(
    (exercises ?? []).map((e) => [
      e.id,
      { name: e.name as string, image: (e.image_urls?.[0] as string) ?? null },
    ]),
  );

  // "Vorige keer": sets uit de meest recente eerdere sessie per oefening.
  const previousByExercise: Record<string, { weight: number | null; reps: number | null }[]> = {};
  if (exerciseIds.length) {
    // Alleen JOUW afgeronde sessies (server-side gefilterd): RLS laat ook
    // gedeelde workouts van gevolgden door en die horen niet in "vorige keer".
    // Scheelt bovendien veel data op de pagina die je mid-workout opent.
    const prev = await allPages((from, to) =>
      supabase
        .from("workout_sets")
        .select(
          "exercise_id, set_number, weight, reps, rir, set_type, session:workout_sessions!inner(id, user_id, performed_at, completed_at)",
        )
        .in("exercise_id", exerciseIds)
        .eq("measurement", "standard")
        .neq("session_id", id)
        .eq("session.user_id", user.id)
        .eq("completed", true)
        .lt("session.performed_at", session.performed_at)
        .not("session.completed_at", "is", null)
        .order("set_number")
        .order("id")
        .range(from, to),
    );
    type PrevRow = {
      exercise_id: string;
      set_number: number;
      weight: number | null;
      reps: number | null;
      rir: number | null;
      set_type: string | null;
      session: { id: string; performed_at: string; completed_at: string | null } | null;
    };
    const latestSessionByEx: Record<string, string> = {};
    const latestTimeByEx: Record<string, string> = {};
    for (const r of (prev ?? []) as unknown as PrevRow[]) {
      if (!r.session || !r.session.completed_at) continue;
      const t = r.session.performed_at;
      if (!latestTimeByEx[r.exercise_id] || t > latestTimeByEx[r.exercise_id]) {
        latestTimeByEx[r.exercise_id] = t;
        latestSessionByEx[r.exercise_id] = r.session.id;
      }
    }
    for (const r of (prev ?? []) as unknown as PrevRow[]) {
      if (!r.session) continue;
      if (r.session.id !== latestSessionByEx[r.exercise_id]) continue;
      if (r.set_type !== "warmup")
        (previousByExercise[r.exercise_id] ??= []).push({
          weight: fromKg(r.weight, unit),
          reps: r.reps,
        });
    }
  }

  // Schema-doelen per oefening (rusttijd + rep-bereik + doel-RIR).
  const goals = new Map<string, number>();
  const counts = new Map<string, number>();
  const links = new Map<string, number[]>();
  const notesByExercise: Record<string, string> = {};
  const restByExercise: Record<string, number> = {};
  const targetByExercise: Record<string, { repLow: number | null; repHigh: number | null }> = {};
  const unilateralByExercise: Record<string, boolean> = {};
  const saved = (session.workout_targets as unknown as { plan?: Snapshot })?.plan;
  if (session.day_id) {
    const { data: planned } = await supabase
      .from("routine_exercises")
      .select("id,exercise_id, sets, rest, rir, reps, reps_max, unilateral, notes, superset_group")
      .order("position")
      .eq("day_id", session.day_id);
    for (const p of (planned ?? []) as {
      id: string;
      exercise_id: string;
      rir: number | null;
      sets: number;
      rest: string | null;
      superset_group: number | null;
      notes: string | null;
      reps: number | null;
      reps_max: number | null;
      unilateral: boolean | null;
    }[]) {
      if (p.rir != null) goals.set(p.exercise_id, p.rir);
      const goal =
        saved?.entries.find((v) => v.id === p.id && v.exercise_id === p.exercise_id) ?? p;
      counts.set(p.exercise_id, goal.sets);
      const entries = links.get(p.exercise_id) ?? [];
      entries.push(p.superset_group ?? 0);
      links.set(p.exercise_id, entries);
      if (p.notes) notesByExercise[p.exercise_id] = p.notes;
      const secs = parseRestToSeconds(p.rest);
      if (secs) restByExercise[p.exercise_id] = secs;
      targetByExercise[p.exercise_id] = { repLow: goal.reps, repHigh: goal.reps_max };
      if (p.unilateral) unilateralByExercise[p.exercise_id] = true;
    }
  }

  // Groepeer sets per oefening (volgorde van eerste voorkomen).
  const groups: LoggerInitialGroup[] = [];
  const indexByExercise = new Map<string, number>();
  for (const s of setRows) {
    const key = JSON.stringify([s.position, s.exercise_id]);
    let gi = indexByExercise.get(key);
    if (gi === undefined) {
      gi = groups.length;
      indexByExercise.set(key, gi);
      const meta = metaById.get(s.exercise_id);
      const target = targetByExercise[s.exercise_id];
      const repTarget =
        target?.repLow != null
          ? target.repHigh != null && target.repHigh !== target.repLow
            ? `${target.repLow}-${target.repHigh}`
            : String(target.repLow)
          : null;
      groups.push({
        exerciseId: s.exercise_id,
        name: meta?.name ?? s.exercise_name ?? "Oefening",
        image: meta?.image ?? null,
        restSeconds: restByExercise[s.exercise_id] ?? null,
        targetRir: goals.get(s.exercise_id),
        instruction: notesByExercise[s.exercise_id],
        superset: links.get(s.exercise_id)?.shift() || null,
        previous: previousByExercise[s.exercise_id] ?? [],
        planned: counts.get(s.exercise_id),
        unilateral: isStandard(s)
          ? (s.unilateral ?? unilateralByExercise[s.exercise_id] ?? false)
          : false,
        repTarget,
        sets: [],
      });
    }
    if (isStandard(s) && s.unilateral) groups[gi].unilateral = true;
    groups[gi].sets.push({
      ...measureFields(s),
      reps: s.reps,
      kg: s.weight,
      maxKg: s.one_rep_max,
      source: s.input_unit,
      weight: fromKg(s.weight, unit),
      oneRm: fromKg(s.one_rep_max, unit),
      rir: s.rir,
      setType: s.set_type,
      completed: s.completed,
    });
  }

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-canvas">
      <UnitProvider unit={unit} key={unit}>
        <WorkoutLogger
          // Revalidation may switch to editing before the redirect to the summary.
          // Never save the pre-completion form as a new edit draft.
          key={session.id + (session.completed_at ? "-edit" : "-active")}
          owner={user.id}
          sessionId={session.id}
          coachTips={tips as Note[]}
          editing={Boolean(session.completed_at)}
          initialDuration={session.duration_seconds ?? 0}
          performedAt={session.performed_at}
          dayName={session.day_name ?? "Workout"}
          initialGroups={groups}
          initialNotes={session.notes ?? ""}
        />
      </UnitProvider>
    </div>
  );
}

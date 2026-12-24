import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { CoachReply, FeedbackList, Videos, type ExerciseRef } from "@/components/CoachTools";
import { createClient } from "@/lib/supabase/server";
import { getT, getUnit } from "@/lib/serverLang";
import { gymDay } from "@/lib/training";
import { allPages } from "@/lib/pages";
import { describeSet } from "@/lib/measurement";
import { clipFields, labels, type Review } from "@/lib/coaching";
import { validSnapshot, type Snapshot } from "@/lib/program";
import { displayKg } from "@/lib/units";

export default async function CoachSession({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: s } = await db
    .from("workout_sessions")
    .select("id,user_id,day_name,performed_at,notes,workout_targets(plan)")
    .eq("id", id)
    .not("completed_at", "is", null)
    .maybeSingle();
  if (!s) notFound();
  const { data: rel } = await db
    .from("coach_clients")
    .select("id")
    .eq("coach_id", user.id)
    .eq("client_id", s.user_id)
    .eq("status", "active")
    .maybeSingle();
  if (!rel) notFound();
  const [{ lang }, unit, rows, review, check, notes, profile, clips] = await Promise.all([
    getT(),
    getUnit(),
    allPages((a, b) =>
      db
        .from("workout_sets")
        .select(
          "position,set_number,set_type,exercise_id,exercise_name,weight,reps,unilateral,measurement,left_reps,right_reps,elapsed_s,distance_m",
        )
        .eq("session_id", id)
        .eq("completed", true)
        .order("position")
        .order("set_number")
        .order("id")
        .range(a, b),
    ),
    db
      .from("training_reviews")
      .select("*")
      .eq("session_id", id)
      .eq("relation_id", rel.id)
      .maybeSingle(),
    db
      .from("coach_checks")
      .select("*")
      .eq("session_id", id)
      .eq("relation_id", rel.id)
      .maybeSingle(),
    db
      .from("coach_feedback")
      .select("*")
      .eq("session_id", id)
      .eq("relation_id", rel.id)
      .order("created_at", { ascending: false }),
    db.from("profiles").select("display_name,username").eq("id", s.user_id).maybeSingle(),
    db.from("coach_clips").select(clipFields).eq("session_id", id).eq("relation_id", rel.id),
  ]);
  const en = lang === "en",
    r = review.data as Review | null;
  const name = profile.data?.display_name || profile.data?.username || (en ? "Athlete" : "Sporter");
  const plan = (s.workout_targets as unknown as { plan?: Snapshot })?.plan;
  const exercises = [
    ...new Map(
      rows.map((w) => [
        w.exercise_id,
        { id: w.exercise_id, name: w.exercise_name || w.exercise_id },
      ]),
    ).values(),
  ];
  const checked =
    !!check.data &&
    [r?.updated_at, ...(clips.data ?? []).map((v) => v.created_at)].every(
      (time) => !time || Date.parse(time) <= Date.parse(check.data.checked_at),
    );
  return (
    <>
      <Header email={user.email} />
      <main className="max-w-xl mx-auto px-4 py-6">
        <Link href="/coach" className="text-sm text-primary">
          ← {en ? "Coaching" : "Begeleiding"}
        </Link>
        <h1 className="text-3xl font-bold mt-3">{name}</h1>
        <p className="text-sm text-muted mb-4">
          {s.day_name} · {gymDay(s.performed_at)}
        </p>
        {r && (
          <section className="card-flat p-4 mb-4">
            <h2 className="font-semibold text-primary">
              {labels[r.feeling][en ? 1 : 0]}{" "}
              {r.wants_reply && (en ? "· Feedback requested" : "· Feedback gevraagd")}
            </h2>
            <p className="break-words whitespace-pre-wrap text-sm mt-2">{r.comment}</p>
          </section>
        )}
        {s.notes && <p className="mb-3 text-sm break-words whitespace-pre-wrap">{s.notes}</p>}
        <div className="card-flat p-4 divide-y divide-line">
          {[
            ...new Set([
              ...exercises.map((e) => e.id),
              ...(validSnapshot(plan) ? plan.entries.map((e) => e.exercise_id) : []),
            ]),
          ].map((eid) => {
            const target = validSnapshot(plan)
              ? plan.entries.find((e) => e.exercise_id === eid)
              : undefined;
            const sets = rows.filter((w) => w.exercise_id === eid);
            return (
              <section key={eid} className="py-2">
                <h3 className="font-medium">{sets[0]?.exercise_name || target?.name || eid}</h3>
                {target && (
                  <p className="text-xs mt-1 text-primary">
                    {en ? "Planned" : "Gepland"} · {target.sets} × {target.reps ?? "—"}
                    {target.reps_max ? "–" + target.reps_max : ""}
                    {target.weight != null
                      ? " · " + displayKg(target.weight, unit) + " " + unit
                      : ""}
                  </p>
                )}
                {!sets.length && (
                  <p className="text-xs text-muted">{en ? "Not performed" : "Niet uitgevoerd"}</p>
                )}
                {sets.map((w, i) => (
                  <div className="text-sm flex justify-between gap-3 mt-2" key={i}>
                    <span className="text-muted">
                      Set {w.set_number} {w.set_type === "warmup" ? " · Warm-up" : ""}
                    </span>
                    <span>{describeSet(w, unit, en)}</span>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
        {!!clips.data?.length && (
          <Videos session={id} view en={en} coaches={[]} clips={clips.data} exercises={exercises} />
        )}
        <CoachReply
          relation={rel.id}
          session={id}
          rows={rows as ExerciseRef[]}
          unit={unit}
          en={en}
          checked={checked}
        />
        <FeedbackList coach notes={notes.data ?? []} unit={unit} en={en} />
        <Link className="min-h-12 flex items-center text-primary" href={"/messages/" + s.user_id}>
          {en ? "Open conversation" : "Open gesprek"} →
        </Link>
      </main>
    </>
  );
}

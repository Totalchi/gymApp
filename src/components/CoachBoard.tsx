import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { allPages } from "@/lib/pages";
import { gymDay } from "@/lib/training";
import {
  clipFields,
  labels,
  tasksFor,
  type Relation,
  type Session,
  type Review,
  type Note,
  type Check,
  type Clip,
} from "@/lib/coaching";
import { FeedbackList, ReviewForm, Videos } from "./CoachTools";
import type { WeightUnit } from "@/lib/units";

export async function CoachBoard({
  clients,
  names,
  en,
}: {
  clients: Relation[];
  names: Record<string, string>;
  en: boolean;
}) {
  if (!clients.length) return null;
  const db = await createClient();
  const ids = clients.map((c) => c.id);
  const since = new Date(Date.now() - 28 * 86400000).toISOString();
  const [sessions, reviews, notes, checks, clips] = await Promise.all([
    allPages((a, b) =>
      db
        .from("workout_sessions")
        .select(
          "id,day_name,user_id,performed_at,workout_targets!inner(plan),workout_sets(exercise_id,exercise_name,completed,measurement,weight,reps,set_type,unilateral)",
        )
        .in(
          "user_id",
          clients.map((c) => c.client_id),
        )
        .not("completed_at", "is", null)
        .gte("performed_at", since)
        .order("id")
        .range(a, b),
    ),
    allPages((a, b) =>
      db
        .from("training_reviews")
        .select("*")
        .in("relation_id", ids)
        .order("session_id")
        .range(a, b),
    ),
    allPages((a, b) =>
      db.from("coach_feedback").select("*").in("relation_id", ids).order("id").range(a, b),
    ),
    allPages((a, b) =>
      db
        .from("coach_checks")
        .select("*")
        .in("relation_id", ids)
        .order("session_id")
        .order("relation_id")
        .range(a, b),
    ),
    allPages((a, b) =>
      db.from("coach_clips").select(clipFields).in("relation_id", ids).order("id").range(a, b),
    ),
  ]);
  const tasks = tasksFor(
    clients,
    sessions as unknown as Session[],
    reviews as Review[],
    notes as Note[],
    checks as Check[],
    clips as Clip[],
  );
  const open = tasks.filter((t) => t.review || t.diff.length || t.video);
  const unread = tasks.filter((t) => t.pending);
  return (
    <section className="card-flat mb-5 p-4">
      <h2 className="text-xl font-semibold">
        {en ? "To review" : "Nog te bekijken"} · {open.length}
      </h2>
      <p className="text-xs text-muted my-2">
        {en
          ? "Shared check-ins, videos and differences in assigned workouts over the past 28 days. Days off don’t count."
          : "Gedeelde evaluaties, video’s en afwijkingen van toegewezen trainingen in de laatste 28 dagen. Rustdagen tellen niet mee."}
      </p>
      {!open.length && (
        <p className="text-sm py-2">{en ? "You’re up to date." : "Alles is nagekeken."}</p>
      )}
      <div className="divide-y divide-line max-h-[28rem] overflow-auto">
        {open.map((t) => (
          <Link
            className="block py-3 hover:text-primary"
            key={t.session}
            href={"/coach/review/" + t.session}
          >
            <div className="flex items-center justify-between gap-2">
              <strong className="break-words min-w-0">{names[t.client]}</strong>
              <span className="text-xs text-muted shrink-0">{gymDay(t.date)} →</span>
            </div>
            <div className="flex flex-wrap gap-2 text-sm text-primary mt-1">
              {t.question && <b>{en ? "Feedback requested" : "Feedback gevraagd"}</b>}
              {t.review && <span>{labels[t.review.feeling][en ? 1 : 0]}</span>}
              {t.video && <span>Video</span>}
            </div>
            {!!t.diff.length && (
              <p className="text-xs text-muted mt-1">
                {en ? "Plan differs" : "Anders dan gepland"} · {t.diff.join(", ")}
              </p>
            )}
            {t.review?.comment && (
              <p className="text-sm text-muted break-words line-clamp-2 mt-1">{t.review.comment}</p>
            )}
          </Link>
        ))}
      </div>
      {!!unread.length && (
        <details className="border-t border-line">
          <summary className="cursor-pointer py-3 text-sm font-medium">
            {en ? "Feedback not yet read" : "Feedback nog niet gelezen"} ·{" "}
            {unread.reduce((n, t) => n + t.pending, 0)}
          </summary>
          {unread.map((t) => (
            <Link
              href={"/coach/review/" + t.session}
              key={t.session}
              className="block text-sm py-3 text-primary"
            >
              {names[t.client]} · {gymDay(t.date)} · {t.pending} →
            </Link>
          ))}
        </details>
      )}
    </section>
  );
}

export async function AthleteReview({
  session,
  user,
  en,
  unit,
  exercises,
}: {
  session: string;
  user: string;
  en: boolean;
  unit: WeightUnit;
  exercises: { id: string; name: string }[];
}) {
  const db = await createClient();
  const [relations, review, feedback, clips] = await Promise.all([
    db.from("coach_clients").select("id,coach_id").eq("client_id", user).eq("status", "active"),
    db
      .from("training_reviews")
      .select("*")
      .eq("session_id", session)
      .eq("client_id", user)
      .maybeSingle(),
    db
      .from("coach_feedback")
      .select("*")
      .eq("session_id", session)
      .order("created_at", { ascending: false }),
    db.from("coach_clips").select(clipFields).eq("session_id", session).eq("client_id", user),
  ]);
  if (relations.error || review.error || feedback.error || clips.error)
    return (
      <p className="text-sm text-muted mt-4">
        {en
          ? "Evaluation unavailable. Reload to retry."
          : "Evaluatie tijdelijk niet beschikbaar. Vernieuw om opnieuw te proberen."}
      </p>
    );
  const people = relations.data.length
    ? (
        await db
          .from("profiles")
          .select("id,display_name,username")
          .in(
            "id",
            relations.data.map((r) => r.coach_id),
          )
      ).data
    : [];
  const coaches = relations.data.map((r) => {
    const p = people?.find((p) => p.id === r.coach_id);
    return { id: r.id, name: p?.display_name || p?.username || "Coach " + r.coach_id.slice(0, 6) };
  });
  return (
    <>
      <ReviewForm session={session} initial={review.data} en={en} coaches={coaches} />
      {coaches.map((c) => {
        const notes = feedback.data.filter((n) => n.relation_id === c.id);
        return notes.length ? (
          <section className="mt-4 text-left" key={c.id}>
            <h2 className="font-semibold mb-2">{c.name} · Feedback</h2>
            <FeedbackList notes={notes} en={en} unit={unit} />
          </section>
        ) : null;
      })}
      <Videos
        key={session}
        session={session}
        coaches={coaches}
        clips={clips.data}
        exercises={exercises}
        en={en}
      />
    </>
  );
}
export async function AthleteNotes({
  relations,
  en,
  unit,
}: {
  relations: { id: string; name: string }[];
  en: boolean;
  unit: WeightUnit;
}) {
  if (!relations.length) return null;
  const db = await createClient();
  const notes = await allPages((a, b) =>
    db
      .from("coach_feedback")
      .select("*")
      .in(
        "relation_id",
        relations.map((r) => r.id),
      )
      .order("created_at", { ascending: false })
      .order("id")
      .range(a, b),
  );
  if (!notes.length) return null;
  return (
    <section className="card-flat mb-5 p-4">
      <h2 className="font-semibold mb-2">{en ? "Coach feedback" : "Feedback van je coach"}</h2>
      <div className="max-h-96 space-y-3 overflow-auto">
        {notes.map((n) => (
          <div key={n.id}>
            <Link
              className="inline-flex py-2 text-primary text-sm"
              href={"/workout/" + n.session_id + "/done"}
            >
              {relations.find((r) => r.id === n.relation_id)?.name} ·{" "}
              {en ? "View workout" : "Training bekijken"} →
            </Link>
            <FeedbackList en={en} notes={[n]} unit={unit} />
          </div>
        ))}
      </div>
    </section>
  );
}

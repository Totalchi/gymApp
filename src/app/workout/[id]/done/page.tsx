import { AthleteReview } from "@/components/CoachBoard";
import { compareTargets, validSnapshot, type Snapshot } from "@/lib/program";
import { PlanReview } from "@/components/PlanReview";
import { describeSet, isStandard } from "@/lib/measurement";
import { variantBests, metricName, metricValue } from "@/lib/variantRecords";
import { allPages } from "@/lib/pages";
import { Trophy, CircleCheck, Flame } from "lucide-react";
import { gymDay, volumeOf, trainingStreak } from "@/lib/training";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { Confetti } from "@/components/Confetti";
import { getT, getUnit } from "@/lib/serverLang";
import { displayKg } from "@/lib/units";
import { personalBests } from "@/lib/records";
import { SessionPlan } from "@/components/SessionPlan";

export default async function WorkoutDonePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ finished?: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ t, lang }, unit, { data: session }, thisSets, dates] = await Promise.all([
    getT(),
    getUnit(),
    supabase
      .from("workout_sessions")
      .select("id, day_name, performed_at, duration_seconds,notes,workout_targets(plan)")
      .eq("user_id", user.id)
      .not("completed_at", "is", null)
      .eq("id", id)
      .single(),
    allPages((from, to) =>
      supabase
        .from("workout_sets")
        .select(
          "exercise_id, exercise_name, weight, reps, rir, set_type, unilateral, position, measurement,left_reps,right_reps,elapsed_s,distance_m,input_unit",
        )
        .eq("session_id", id)
        .eq("completed", true)
        .order("position")
        .order("set_number")
        .order("id")
        .range(from, to),
    ),
    allPages((from, to) =>
      supabase
        .from("workout_sessions")
        .select("performed_at")
        .eq("user_id", user.id)
        .not("completed_at", "is", null)
        .order("id")
        .range(from, to),
    ),
  ]);
  if (!session) notFound();
  const plan = (session.workout_targets as unknown as { plan?: Snapshot })?.plan;
  const sets = thisSets.filter((s) => s.set_type !== "warmup");
  const exerciseIds = Array.from(new Set(sets.map((s) => s.exercise_id)));
  const choices = new Map<
    string,
    { name: string; id: string; position: number; sets: number; reps: number }
  >();
  for (const s of sets) {
    if (!isStandard(s) || !s.reps) continue;
    const key = JSON.stringify([s.exercise_id, s.position]);
    const old = choices.get(key);
    if (old) old.sets++;
    else
      choices.set(key, {
        name: s.exercise_name ?? s.exercise_id,
        id: s.exercise_id,
        position: s.position,
        sets: 1,
        reps: s.reps!,
      });
  }
  const history = exerciseIds.length
    ? await allPages((from, to) =>
        supabase
          .from("workout_sets")
          .select(
            "exercise_id,session_id,weight,reps,rir,set_type,unilateral,measurement,left_reps,right_reps,elapsed_s,distance_m,session:workout_sessions!inner(performed_at)",
          )
          .in("exercise_id", exerciseIds)
          .neq("session_id", id)
          .eq("session.user_id", user.id)
          .eq("completed", true)
          .not("session.completed_at", "is", null)
          .lt("session.performed_at", session.performed_at)
          .order("id")
          .range(from, to),
      )
    : [];
  const { first, records: prs } = personalBests(thisSets, history);
  const improved = variantBests(thisSets, history);
  const setCount = thisSets.length;
  const minutes = session.duration_seconds ? Math.round(session.duration_seconds / 60) : null;
  const en = lang === "en",
    loc = en ? "en-GB" : "nl-BE";
  const amount = (kg: number, precision = 1) =>
    displayKg(kg, unit, precision).toLocaleString(loc, {
      maximumFractionDigits: precision,
    }) +
    " " +
    unit;
  const labels = en
    ? {
        weight: "Heaviest set",
        volume: "Working volume",
        e1rm: "Estimated 1RM",
        reps: "Reps",
      }
    : {
        weight: "Zwaarste set",
        volume: "Werkvolume",
        e1rm: "Geschatte 1RM",
        reps: "Herhalingen",
      };
  // Dag-streak (aaneengesloten trainingsdagen, eindigend vandaag/gisteren).
  const streak = trainingStreak(
    new Set((dates ?? []).map((d) => gymDay(d.performed_at))),
    gymDay(new Date()),
  );
  return (
    <>
      <Header email={user.email} />
      <Confetti fire={(await searchParams).finished === "1" && prs.length > 0} />
      <main className="mx-auto max-w-lg px-4 py-10 text-center">
        <div className="mb-3 inline-block animate-pop text-6xl">
          <CircleCheck aria-hidden="true" size={46} className="text-success" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{t("done.title")}</h1>
        <p className="mt-1 text-muted">{session.day_name}</p>

        {streak >= 2 && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-warning/30 bg-warning/10 px-4 py-1.5 text-sm font-semibold text-warning">
            <Flame aria-hidden="true" size={18} className="inline-block align-text-bottom" />{" "}
            {streak} {t("done.streakDays")}
          </div>
        )}

        <div className="mt-6 grid grid-cols-3 gap-3">
          {[
            {
              label: t("done.duration"),
              value: minutes != null ? `${minutes} ${t("done.min")}` : "—",
            },
            { label: t("done.sets"), value: setCount },
            {
              label: lang === "en" ? "Total volume" : "Totaalvolume",
              value: amount(volumeOf(thisSets)),
            },
          ].map((s) => (
            <div key={s.label} className="card p-2 sm:p-4">
              <p className="text-base sm:text-xl font-bold tabular-nums">{s.value}</p>
              <p className="mt-0.5 text-xs text-faint">{s.label}</p>
            </div>
          ))}
        </div>

        <p className="mt-3 text-sm text-muted">
          {lang === "en" ? "Working volume" : "Werkvolume"} · {amount(volumeOf(sets))}
        </p>
        <AthleteReview
          user={user.id}
          en={en}
          session={id}
          unit={unit}
          exercises={[
            ...new Map(
              thisSets.map((s) => [
                s.exercise_id,
                { id: s.exercise_id, name: s.exercise_name ?? s.exercise_id },
              ]),
            ).values(),
          ]}
        />
        {!!improved.length && (
          <section className="mt-5 card-flat p-4 text-left">
            <h2 className="font-semibold text-primary">
              {en ? "New personal bests" : "Nieuwe records"}
            </h2>
            {improved.map(({ key, name, id, metric, previous }) => (
              <Link key={key} href={"/exercises/" + id} className="mt-3 block text-sm">
                <strong>{name || id}</strong> · {metricName(metric, unit, en)}
                <span className="block tabular-nums text-muted">
                  {metricValue(previous, unit, en)} →{" "}
                  <strong className="text-fg">{metricValue(metric, unit, en)}</strong>
                </span>
              </Link>
            ))}
          </section>
        )}
        {!!first.length && (
          <p className="mt-2 text-sm text-muted">
            {en ? "First measurement" : "Eerste meting"} · {[...new Set(first)].join(", ")}
          </p>
        )}
        {prs.length > 0 && (
          <div className="mt-6 rounded-2xl border border-warning/40 bg-warning/10 p-5 text-left shadow-[0_8px_30px_-8px_rgb(245_158_11_/_0.35)]">
            <h2 className="mb-3 text-center font-semibold text-warning">
              <Trophy aria-hidden="true" size={18} className="inline-block align-text-bottom" />{" "}
              {prs.length} {prs.length === 1 ? t("done.record") : t("done.records")}
            </h2>
            <ul className="divide-y divide-warning/20">
              {prs.map((pr, i) => (
                <li key={i} className="py-2 text-sm">
                  <Link href={`/exercises/${pr.id}`} className="font-semibold">
                    {pr.name}
                    {pr.unilateral && (en ? " · per side" : " · per kant")}
                  </Link>
                  <p className="mt-1 text-muted">
                    {labels[pr.kind]}
                    {pr.kind === "reps" &&
                      (pr.at
                        ? " · " + amount(pr.at, 3)
                        : en
                          ? " · no extra load"
                          : " · zonder extra gewicht")}
                  </p>
                  <p className="mt-1 font-bold tabular-nums text-warning">
                    {pr.kind === "reps"
                      ? pr.previous
                      : amount(pr.previous, pr.kind === "weight" ? 3 : 1)}{" "}
                    →{" "}
                    {pr.kind === "reps"
                      ? pr.current
                      : amount(pr.current, pr.kind === "weight" ? 3 : 1)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        <section className="card-flat mt-5 p-4 text-left">
          <div className="mb-2 flex justify-between gap-3">
            <h2 className="font-bold">{t("log.summary")}</h2>
            <Link href={`/workout/${id}`} className="text-sm font-medium text-primary">
              {t("log.edit")} →
            </Link>
          </div>
          {[...new Set(thisSets?.map((s) => s.exercise_id))].map((eid) => {
            const rows = thisSets?.filter((s) => s.exercise_id === eid) ?? [];
            return (
              <div key={eid} className="border-t border-line py-3">
                <Link href={`/exercises/${eid}`} className="font-semibold">
                  {rows[0].exercise_name}
                </Link>
                <p className="text-sm text-muted">
                  {rows
                    .map((s) => (s.set_type === "warmup" ? "W " : "") + describeSet(s, unit, en))
                    .join(" · ")}
                </p>
              </div>
            );
          })}
          {session.notes && (
            <p className="whitespace-pre-line text-sm text-muted">{session.notes}</p>
          )}
        </section>
        {sets.some((s) => !isStandard(s)) && (
          <p className="mt-4 text-sm text-muted">
            {en
              ? "Use Repeat in History to reuse all measurements. Routine targets only use Weight and reps."
              : "Kies Herhaal in je geschiedenis om alle meetwijzen opnieuw te gebruiken. Schemadoelen gebruiken alleen Gewicht en reps."}
          </p>
        )}
        {validSnapshot(plan) && plan.entries.length ? (
          <PlanReview session={id} week={plan.week} review={compareTargets(plan, thisSets)} />
        ) : null}
        {session.duration_seconds > 0 && session.duration_seconds <= 86400 && (
          <details className="card-flat p-4 mt-4 text-left text-sm">
            <summary className="font-semibold cursor-pointer py-3">
              {en ? "Apple Health · pilot" : "Apple Gezondheid · proefversie"}
            </summary>
            <p className="text-muted">
              {en
                ? "Requires the separate GymPilot test app. Open the private file on your iPhone and confirm a strength workout. Only the workout ID, start time and duration are included."
                : "Vereist de aparte GymPilot-testapp. Open het privébestand op je iPhone en bevestig dat het een krachttraining is. Alleen het trainingsnummer, de starttijd en de duur worden meegenomen."}
            </p>
            <a
              className="btn-ghost inline-flex mt-3"
              download="GymApp.gymworkout"
              href={
                "data:application/octet-stream;charset=utf-8," +
                encodeURIComponent(
                  JSON.stringify({
                    id,
                    start: Date.parse(session.performed_at) / 1000,
                    seconds: session.duration_seconds,
                  }),
                )
              }
            >
              {en ? "Download for GymPilot" : "Download voor GymPilot"}
            </a>
          </details>
        )}
        <SessionPlan
          session={id}
          title={session.day_name ?? (en ? "My routine" : "Mijn schema")}
          options={Array.from(choices.values())}
        />
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/history" className="btn-primary px-6">
            {t("done.toHistory")}
          </Link>
          <Link
            href="/dashboard"
            className="rounded-xl border border-line px-6 py-2.5 font-medium text-fg transition hover:bg-surface2"
          >
            {t("done.dashboard")}
          </Link>
        </div>
      </main>
    </>
  );
}

import { allPages } from "@/lib/pages";
import { Trophy, CircleCheck, Flame } from "lucide-react";
import { gymDay, volumeOf, trainingStreak } from "@/lib/training";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { Confetti } from "@/components/Confetti";
import { getT, getUnit } from "@/lib/serverLang";
import { estimateOneRepMax } from "@/lib/rir";

interface SetRow {
  exercise_id: string;
  exercise_name: string | null;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  set_type: string;
  session: { performed_at: string } | null;
}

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
  const { t, lang } = await getT();
  const unit = await getUnit();

  const { data: session } = await supabase
    .from("workout_sessions")
    .select("id, day_name, performed_at, duration_seconds,notes")
    .eq("user_id", user?.id ?? "")
    .not("completed_at", "is", null)
    .eq("id", id)
    .single();
  if (!session) notFound();

  const { data: thisSets } = await supabase
    .from("workout_sets")
    .select("exercise_id, exercise_name, weight, reps, rir, set_type, unilateral")
    .eq("session_id", id)
    .eq("completed", true)
    .order("position")
    .order("set_number");
  const sets = (thisSets ?? []).filter((s) => s.weight && s.reps && s.set_type !== "warmup");

  // Totalen (per-zijde telt ×2).
  const volume = volumeOf(thisSets ?? []);
  const setCount = thisSets?.length ?? 0;
  const minutes = session.duration_seconds ? Math.round(session.duration_seconds / 60) : null;

  // Beste prestatie deze sessie per oefening.
  const bestThis: Record<string, { name: string; e1rm: number; weight: number }> = {};
  for (const s of sets) {
    const e1 = estimateOneRepMax(s.weight!, s.reps!, s.rir ?? 0);
    const cur = bestThis[s.exercise_id];
    if (!cur || e1 > cur.e1rm) {
      bestThis[s.exercise_id] = {
        name: s.exercise_name ?? "Oefening",
        e1rm: e1,
        weight: Math.max(cur?.weight ?? 0, s.weight!),
      };
    } else {
      cur.weight = Math.max(cur.weight, s.weight!);
    }
  }

  // Eerdere records ophalen (alle sessies vóór deze).
  const exerciseIds = Object.keys(bestThis);
  const prevBest: Record<string, number> = {};
  if (exerciseIds.length) {
    const prev = await allPages((from, to) =>
      supabase
        .from("workout_sets")
        .select(
          "exercise_id, weight, reps, rir, set_type, session:workout_sessions!inner(performed_at)",
        )
        .in("exercise_id", exerciseIds)
        .neq("session_id", id)
        .eq("session.user_id", user?.id ?? "")
        .eq("completed", true)
        .not("session.completed_at", "is", null)
        .order("id")
        .range(from, to),
    );
    for (const r of (prev ?? []) as unknown as SetRow[]) {
      if (!r.weight || !r.reps || r.set_type === "warmup" || !r.session) continue;
      if (r.session.performed_at >= session.performed_at) continue;
      const e1 = estimateOneRepMax(r.weight, r.reps, r.rir ?? 0);
      prevBest[r.exercise_id] = Math.max(prevBest[r.exercise_id] ?? 0, e1);
    }
  }

  const prs = exerciseIds
    .filter((eid) => bestThis[eid].e1rm > (prevBest[eid] ?? 0) + 0.01)
    .map((eid) => ({
      id: eid,
      name: bestThis[eid].name,
      e1rm: bestThis[eid].e1rm,
      isFirst: !(eid in prevBest),
    }));

  // Dag-streak (aaneengesloten trainingsdagen, eindigend vandaag/gisteren).
  const dates = await allPages((from, to) =>
    supabase
      .from("workout_sessions")
      .select("performed_at")
      .eq("user_id", user?.id ?? "")
      .not("completed_at", "is", null)
      .order("id")
      .range(from, to),
  );
  const streak = trainingStreak(
    new Set((dates ?? []).map((d) => gymDay(d.performed_at))),
    gymDay(new Date()),
  );
  return (
    <>
      <Header email={user?.email} />
      <Confetti fire={(await searchParams).finished === "1" && prs.length > 0} />
      <main className="mx-auto max-w-lg px-4 py-10 text-center">
        <div className="mb-3 inline-block animate-pop text-6xl">
          <CircleCheck aria-hidden="true" size={46} className="text-success" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">{t("done.title")}</h1>
        <p className="mt-1 text-muted">{session.day_name}</p>

        {streak >= 2 && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-sm font-semibold text-amber-300">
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
              value: `${Math.round(volume).toLocaleString()} ${unit}`,
            },
          ].map((s) => (
            <div key={s.label} className="card p-2 sm:p-4">
              <p className="text-base sm:text-xl font-bold tabular-nums">{s.value}</p>
              <p className="mt-0.5 text-xs text-faint">{s.label}</p>
            </div>
          ))}
        </div>

        <p className="mt-3 text-sm text-muted">
          {lang === "en" ? "Working volume" : "Werkvolume"} ·{" "}
          {volumeOf((thisSets ?? []).filter((s) => s.set_type !== "warmup")).toLocaleString(
            lang === "en" ? "en-GB" : "nl-BE",
          )}{" "}
          {unit}
        </p>
        {prs.length > 0 && (
          <div className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-left shadow-[0_8px_30px_-8px_rgb(245_158_11_/_0.35)]">
            <h2 className="mb-3 text-center font-semibold text-amber-300">
              <Trophy aria-hidden="true" size={18} className="inline-block align-text-bottom" />{" "}
              {prs.length} {prs.length === 1 ? t("done.record") : t("done.records")}
            </h2>
            <ul className="space-y-2">
              {prs.map((pr) => (
                <li key={pr.id} className="flex items-center justify-between gap-3">
                  <Link
                    href={`/exercises/${pr.id}`}
                    className="truncate font-medium hover:text-amber-300"
                  >
                    {pr.name}
                  </Link>
                  <span className="shrink-0 text-sm text-amber-200">
                    {pr.isFirst ? t("done.firstTime") : `${pr.e1rm.toFixed(1)} ${unit} e1RM`}
                  </span>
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
                    .map(
                      (s) =>
                        (s.set_type === "warmup" ? "W " : "") +
                        (s.weight ? s.weight + " " + unit + " × " : "") +
                        s.reps +
                        " reps",
                    )
                    .join(" · ")}
                </p>
              </div>
            );
          })}
          {session.notes && (
            <p className="whitespace-pre-line text-sm text-muted">{session.notes}</p>
          )}
        </section>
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

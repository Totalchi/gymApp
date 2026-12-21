import { isStandard, labelFor } from "@/lib/measurement";
import { UnitProvider } from "@/components/UnitProvider";
import { weightRow } from "@/lib/units";
import { redirect } from "next/navigation";
import { ProgressPanel } from "@/components/ProgressPanel";
import { RANGES } from "@/lib/insights";

import { filterWork, summarize, type WorkRow } from "@/lib/insights";

import { gymDay, shiftDay } from "@/lib/training";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { type ChartPoint } from "@/components/LineChart";
import { estimateOneRepMax } from "@/lib/rir";
import { getT, getUnit } from "@/lib/serverLang";

export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; view?: string; lift?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { t, lang } = await getT();

  const loc = lang === "en" ? "en-US" : "nl-NL";

  if (!user) redirect("/login");
  const params = await searchParams;

  const { key: range, days } =
    RANGES.find((r) => r.key === params.range) ??
    RANGES[params.view === "coach" || params.view === "strength" ? 2 : 1];
  const today = gymDay(new Date());
  const since = days ? shiftDay(today, 1 - days) : null;
  // Fetch stable pages so large histories don't stop at the API's default row limit.
  const all: WorkRow[] = [];
  let failed = false;
  const size = 500;
  for (let offset = 0; ; offset += size) {
    let query = supabase
      .from("workout_sets")
      .select(
        "exercise_id,exercise_name,reps,weight,rir,completed,set_type,unilateral,measurement,left_reps,right_reps,elapsed_s,distance_m,exercise:exercises(name,primary_muscles),session:workout_sessions!inner(id,performed_at,user_id,completed_at)",
      )
      .eq("session.user_id", user.id)
      .eq("completed", true)
      .not("session.completed_at", "is", null)
      .neq("set_type", "warmup")
      .order("id");
    // Include a buffer for local midnight in Brussels. Apply exact civil dates below.
    if (since) query = query.gte("session.performed_at", shiftDay(since, -1) + "T00:00:00Z");
    const { data, error } = await query.range(offset, offset + size - 1);
    if (error || !data) {
      failed = true;
      break;
    }
    all.push(...(data as unknown as WorkRow[]));
    if (data.length < size) break;
  }
  const unit = await getUnit();
  const valid = filterWork(all, user.id, since, today);
  const variants = new Map<string, Set<string>>();
  const names = new Map<string, string>();
  for (const s of valid)
    if (!isStandard(s) && s.measurement) {
      const labels = variants.get(s.exercise_id) ?? new Set<string>();
      labels.add(labelFor(s.measurement, lang === "en"));
      variants.set(s.exercise_id, labels);
      names.set(s.exercise_id, s.exercise_name || s.exercise?.name || s.exercise_id);
    }
  const sets = valid.filter(isStandard).map((s) => weightRow(s, unit));
  const { regions, lifts } = summarize(sets);
  // Groepeer per oefening, en daarbinnen per dag het beste geschatte 1RM.
  const byExercise = new Map<string, { name: string; perDay: Map<string, number> }>();

  for (const s of sets) {
    if (!s.weight || !s.reps || !s.session) continue;

    const e1rm = estimateOneRepMax(s.weight, s.reps, s.rir ?? 0);
    if (!e1rm) continue;
    const day = gymDay(s.session.performed_at);
    const entry = byExercise.get(s.exercise_id) ?? {
      name: s.exercise?.name || s.exercise_name || s.exercise_id,
      perDay: new Map(),
    };
    entry.perDay.set(day, Math.max(entry.perDay.get(day) ?? 0, e1rm));
    byExercise.set(s.exercise_id, entry);
  }

  // A single day is the baseline. Show the difference only after a second day.
  const charts = [...byExercise.entries()]
    .sort(([, a], [, b]) => b.perDay.size - a.perDay.size)
    .map(([id, e]) => {
      const points: ChartPoint[] = [...e.perDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, val]) => ({
          label: new Date(day).toLocaleDateString(loc, {
            day: "numeric",
            month: "short",
          }),
          value: Math.round(val * 10) / 10,
        }));
      return {
        id,
        name: e.name,
        points,
        delta: Math.round((points.at(-1)!.value - points[0].value) * 10) / 10,
      };
    });

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-5xl px-4 py-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-3xl font-bold">{t("prog.title")}</h1>
          <Link
            href="/stats"
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-fg transition hover:border-primary hover:text-primary"
          >
            {t("nav.stats")} →
          </Link>
        </div>
        <Link href="/compare" className="card-flat block mb-4 p-4 font-semibold text-primary">
          {lang === "en"
            ? "Compare by location, machine and technique"
            : "Vergelijk per locatie, toestel en uitvoering"}{" "}
          →
        </Link>
        {variants.size > 0 && (
          <section className="card-flat mb-4 p-4">
            <h2 className="mb-2 font-semibold">
              {lang === "en" ? "Other measurements" : "Andere meetwijzen"}
            </h2>
            {[...variants].map(([id, labels]) => {
              return (
                <Link
                  key={id}
                  href={"/exercises/" + id}
                  className="flex min-h-12 items-center justify-between gap-3 border-t border-line py-2 text-sm"
                >
                  <span>
                    {names.get(id)}
                    <span className="block text-xs text-muted">{[...labels].join(" · ")}</span>
                  </span>
                  <span className="text-primary">→</span>
                </Link>
              );
            })}
          </section>
        )}
        <UnitProvider unit={unit} key={unit}>
          <ProgressPanel
            range={range}
            failed={failed}
            regions={regions}
            lifts={lifts}
            charts={charts}
            total={sets.length}
          />
        </UnitProvider>
        <Link
          href="/history"
          className="my-4 inline-flex min-h-11 items-center text-sm font-semibold text-primary"
        >
          {t("nav.history")} →
        </Link>
      </main>
    </>
  );
}

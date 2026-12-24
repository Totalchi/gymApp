import { redirect } from "next/navigation";
import { TrainingSummary } from "@/components/TrainingSummary";
import { displayKg } from "@/lib/units";
import { gymDay, volumeOf } from "@/lib/training";
import Link from "next/link";
import { ProgressTabs } from "@/components/ProgressTabs";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { LineChart, type ChartPoint } from "@/components/LineChart";
import { getT, getUnit } from "@/lib/serverLang";

const RANGES: { key: string; days: number | null }[] = [
  { key: "7d", days: 7 },
  { key: "30d", days: 30 },
  { key: "3m", days: 90 },
  { key: "1y", days: 365 },
  { key: "all", days: null },
];

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const supabase = await createClient();
  const { t, lang } = await getT();
  const unit = await getUnit();
  const loc = lang === "en" ? "en-US" : "nl-NL";

  const params = await searchParams;
  const range = RANGES.find((r) => r.key === params.range)?.key ?? "all";
  const rangeDays = (RANGES.find((r) => r.key === range) ?? RANGES[RANGES.length - 1]).days;
  const cutoff = rangeDays != null ? new Date(Date.now() - rangeDays * 864e5).toISOString() : null;

  // Server-side aggregaties (snel); val terug op client-tellen vóór migratie 0020.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ data: sessionDatesRaw }, { data: dailyRows }, { data: muscleRows }, { data: summary }] =
    await Promise.all([
      supabase
        .from("workout_sessions")
        .select("performed_at, user_id")
        .eq("user_id", user?.id ?? "")
        .not("completed_at", "is", null),
      supabase.rpc("user_daily_volume"),
      supabase.rpc("user_muscle_volume", { p_since: cutoff }),
      supabase.rpc("training_summary", { p_since: cutoff }),
    ]);
  // Alleen je EIGEN sessies (RLS laat ook gedeelde workouts van gevolgden door).
  const sessionDates = (
    (sessionDatesRaw ?? []) as { performed_at: string; user_id: string }[]
  ).filter((s) => s.user_id === user?.id);

  const dayVolume: Record<string, number> = {};
  if (dailyRows) {
    for (const r of dailyRows as { day: string; volume: number }[]) {
      dayVolume[r.day] = Number(r.volume) || 0;
    }
  } else {
    const { data: fb } = await supabase
      .from("workout_sessions")
      .select(
        "performed_at, workout_sets(measurement,left_reps,right_reps,elapsed_s,distance_m,weight, reps,completed,unilateral)",
      )
      .eq("user_id", user?.id ?? "")
      .not("completed_at", "is", null);
    for (const s of fb ?? []) {
      const day = gymDay(s.performed_at);
      const v = volumeOf(s.workout_sets);
      dayVolume[day] = (dayVolume[day] ?? 0) + v;
    }
  }

  // Per week: totaal volume + aantal workouts (laatste 12 weken, maandag-start).
  const weekStart = (d: Date) => {
    const x = new Date(d);
    const day = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - day);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const WEEKN = 12;
  const weeks: { label: string; volume: number; count: number }[] = [];
  const weekIdx = new Map<string, number>();
  const thisWeekStart = weekStart(new Date(gymDay(new Date())));
  for (let i = WEEKN - 1; i >= 0; i--) {
    const d = new Date(thisWeekStart);
    d.setDate(d.getDate() - i * 7);
    weekIdx.set(d.toISOString().slice(0, 10), weeks.length);
    weeks.push({
      label: d.toLocaleDateString(loc, { day: "numeric", month: "short" }),
      volume: 0,
      count: 0,
    });
  }
  for (const [dayStr, vol] of Object.entries(dayVolume)) {
    const idx = weekIdx.get(weekStart(new Date(dayStr)).toISOString().slice(0, 10));
    if (idx != null) weeks[idx].volume += vol;
  }
  for (const s of sessionDates) {
    const idx = weekIdx.get(
      weekStart(new Date(gymDay(s.performed_at)))
        .toISOString()
        .slice(0, 10),
    );
    if (idx != null) weeks[idx].count += 1;
  }
  const volumePoints: ChartPoint[] = weeks.map((w) => ({
    label: w.label,
    value: Math.round(displayKg(w.volume, unit)),
  }));
  const maxWeekCount = Math.max(1, ...weeks.map((w) => w.count));
  const hasWeekData = weeks.some((w) => w.count > 0);

  // Spiergroep-verdeling (binnen gekozen periode).
  const muscleVolume: Record<string, number> = {};
  if (muscleRows) {
    for (const r of muscleRows as { muscle: string; volume: number }[]) {
      muscleVolume[r.muscle] = Number(r.volume) || 0;
    }
  } else {
    const { data: setRows } = await supabase
      .from("workout_sets")
      .select(
        "measurement,left_reps,right_reps,elapsed_s,distance_m,weight, reps, unilateral, exercise:exercises(primary_muscles), session:workout_sessions!inner(performed_at)",
      )
      .eq("session.user_id", user?.id ?? "")
      .eq("completed", true)
      .not("session.completed_at", "is", null);
    for (const r of (setRows ?? []) as unknown as {
      weight: number | null;
      reps: number | null;
      unilateral: boolean;
      exercise: { primary_muscles: string[] } | null;
      session: { performed_at: string } | null;
    }[]) {
      if (cutoff && (!r.session || r.session.performed_at < cutoff)) continue;
      const v = volumeOf([r]);
      if (!v || !r.exercise) continue;
      for (const m of r.exercise.primary_muscles ?? []) {
        muscleVolume[m] = (muscleVolume[m] ?? 0) + v;
      }
    }
  }
  const muscles = Object.entries(muscleVolume).sort(([, a], [, b]) => b - a);
  const maxMuscle = muscles[0]?.[1] ?? 1;

  // Kalender: laatste 16 weken (start op maandag).
  const WEEKS = 16;
  const today = new Date(gymDay(new Date()));
  const end = new Date(today);
  // Naar zondag van deze week toe (eind van het raster).
  end.setDate(end.getDate() + ((7 - end.getDay()) % 7));
  const start = new Date(end);
  start.setDate(start.getDate() - (WEEKS * 7 - 1));

  const columns: { date: string; volume: number }[][] = [];
  const cursor = new Date(start);
  for (let w = 0; w < WEEKS; w++) {
    const col: { date: string; volume: number }[] = [];
    for (let d = 0; d < 7; d++) {
      const key = cursor.toISOString().slice(0, 10);
      col.push({ date: key, volume: dayVolume[key] ?? 0 });
      cursor.setDate(cursor.getDate() + 1);
    }
    columns.push(col);
  }

  const trained = new Set([
    ...Object.keys(dayVolume),
    ...sessionDates.map((s) => gymDay(s.performed_at)),
  ]);
  const cellColor = (v: number, date: string) => {
    if (!v && trained.has(date)) return "bg-primary/25 ring-1 ring-inset ring-primary/60";
    if (v <= 0) return "bg-surface2";
    if (v < 2000) return "bg-primary/25";
    if (v < 5000) return "bg-primary/45";
    if (v < 9000) return "bg-primary/70";
    return "bg-primary";
  };

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-3xl px-4 py-5">
        <h1 className="text-3xl font-bold">{t("prog.title")}</h1>
        <ProgressTabs view="stats" range={range} />
        <div className="flex flex-wrap items-center justify-between gap-1 sm:justify-start">
          {RANGES.map((r) => (
            <a
              key={r.key}
              aria-current={range === r.key ? "page" : undefined}
              href={`/stats?range=${r.key}`}
              className="inline-flex min-h-11 items-center justify-center border-b-2 border-transparent px-1 text-xs font-semibold text-muted aria-[current=page]:border-primary aria-[current=page]:text-primary sm:px-4 sm:text-sm"
            >
              {r.key === "7d" ? (lang === "en" ? "7 days" : "7 dagen") : t(`range.${r.key}`)}
            </a>
          ))}
        </div>
        <section className="mb-5 mt-4 card-flat p-4">
          <h2 className="font-semibold mb-3">
            {lang === "en" ? "Your training" : "Jouw trainingen"}
          </h2>
          {summary ? (
            <TrainingSummary data={summary} unit={unit} en={lang === "en"} />
          ) : (
            <p className="text-sm text-muted">
              {lang === "en" ? "Summary unavailable." : "Overzicht tijdelijk niet beschikbaar."}
            </p>
          )}
        </section>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface px-4 py-2 text-sm">
          <span className="text-muted">
            {lang === "en"
              ? "The charts below include warm-ups."
              : "De grafieken hieronder tellen opwarmsets mee."}
          </span>
          <a
            className="inline-flex min-h-11 items-center font-semibold text-primary"
            href="/planning#compare"
          >
            {lang === "en" ? "Compare work volume" : "Werkvolume vergelijken"} →
          </a>
        </div>
        {/* Kalender */}
        <section className="mb-6 card-flat p-5">
          <h2 className="mb-3 font-semibold">{t("stats.calendar")}</h2>
          <div className="flex gap-1 overflow-x-auto pb-1">
            {columns.map((col, i) => (
              <div key={i} className="flex flex-1 flex-col gap-1">
                {col.map((cell) => (
                  <div
                    key={cell.date}
                    title={`${cell.date} ${trained.has(cell.date) ? (lang === "en" ? "Workout" : "Training") : ""}: ${Math.round(displayKg(cell.volume, unit)).toLocaleString(loc)} ${unit}`}
                    className={`aspect-square w-full rounded-sm ${cellColor(cell.volume, cell.date)}`}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-faint">
            <span>{t("stats.less")}</span>
            <span className="h-3 w-3 rounded-sm bg-surface2" />
            <span className="h-3 w-3 rounded-sm bg-primary/25" />
            <span className="h-3 w-3 rounded-sm bg-primary/45" />
            <span className="h-3 w-3 rounded-sm bg-primary/70" />
            <span className="h-3 w-3 rounded-sm bg-primary" />
            <span>{t("stats.more")}</span>
          </div>
        </section>

        {/* Volume + workouts per week */}
        {hasWeekData && (
          <>
            <section className="mb-6 card-flat p-5">
              <h2 className="mb-2 font-semibold">{t("stats.weeklyVolume")}</h2>
              <LineChart points={volumePoints} unit={unit} />
            </section>

            <section className="mb-6 card-flat p-5">
              <h2 className="mb-3 font-semibold">{t("stats.workoutsPerWeek")}</h2>
              <div className="flex h-28 items-end justify-between gap-1">
                {weeks.map((w, i) => (
                  <div
                    key={i}
                    className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                  >
                    <span className="text-[10px] tabular-nums text-faint">{w.count || ""}</span>
                    <div
                      className="w-full rounded-t bg-primary"
                      style={{ height: `${(w.count / maxWeekCount) * 80}px` }}
                    />
                    <span className="text-[10px] text-faint">{w.label}</span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* Spiergroep-verdeling */}
        <section className="card-flat p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              {t("stats.volumePerMuscle")} · {t(`range.${range}`)}
            </h2>
          </div>
          {muscles.length === 0 ? (
            <p className="text-sm text-faint">
              {t("stats.noSets")}{" "}
              <Link href="/dashboard" className="text-primary hover:underline">
                {t("stats.startWorkout")}
              </Link>
              .
            </p>
          ) : (
            <div className="space-y-2">
              {muscles.map(([muscle, vol]) => (
                <div key={muscle} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 text-right text-xs capitalize text-muted">
                    {muscle}
                  </span>
                  <div className="h-4 flex-1 overflow-hidden rounded-full bg-surface2">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.max(3, (vol / maxMuscle) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="w-24 shrink-0 text-right text-xs tabular-nums text-faint">
                    {Math.round(displayKg(vol, unit)).toLocaleString(loc)} {unit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <nav
          aria-label={lang === "en" ? "More about your progress" : "Meer over je vooruitgang"}
          className="card-flat mt-5 divide-y divide-line text-sm font-medium"
        >
          {[
            ["/achievements", t("ach.title")],
            ["/compare", lang === "en" ? "Compare" : "Vergelijken"],
            ["/transfer", lang === "en" ? "Backup and import" : "Back-up en import"],
          ].map(([href, label]) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              className="flex min-h-12 items-center justify-between px-4"
            >
              {label}
              <span aria-hidden="true" className="text-faint">
                ›
              </span>
            </Link>
          ))}
          <a href="/api/export" className="flex min-h-12 items-center justify-between px-4">
            {t("stats.export")}
            <span aria-hidden="true" className="text-faint">
              ↓
            </span>
          </a>
        </nav>
      </main>
    </>
  );
}

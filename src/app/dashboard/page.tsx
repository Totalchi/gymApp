import { CoachUpdates } from "@/components/CoachUpdates";
import { calendar, type Exceptions } from "@/lib/calendar";
import { nextDay } from "@/lib/targets";
import { allPages } from "@/lib/pages";
import { displayKg } from "@/lib/units";
import { Activity, PersonStanding, GraduationCap, FolderPlus } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { OfflineAccess } from "@/components/OfflineAccess";
import { Header } from "@/components/Header";
import { redirect } from "next/navigation";
import { WeightArt } from "@/components/WeightArt";
import { Submit } from "@/components/Submit";
import { gymDay, gymZone, trainingWeek, trainingStreak, volumeOf } from "@/lib/training";
import { getT, getUnit } from "@/lib/serverLang";
import {
  createRoutine,
  deleteRoutine,
  duplicateRoutine,
  createFolder,
  deleteFolder,
  setRoutineFolder,
} from "@/app/routines/actions";
import { startWorkout, startEmptyWorkout, repeatWorkout } from "@/app/workout/actions";
import { StartRoutineButton } from "@/components/StartRoutineButton";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DAY_TYPE_LABELS, type DayType } from "@/lib/types";

interface RoutineRow {
  rotate_days?: boolean;
  created_at?: string;
  id: string;
  name: string;
  description: string | null;
  folder_id: string | null;
  assigned_by: string | null;
  routine_days: {
    id: string;
    name: string;
    day_type: DayType;
    day_order: number;
    weekday: number | null;
  }[];
}

function RoutineCard({
  r,
  folders,
  t,
}: {
  r: RoutineRow;
  folders: { id: string; name: string }[];
  t: (k: string) => string;
}) {
  const dayTypes = [...new Set(r.routine_days.map((d) => d.day_type))];
  return (
    <div className="group relative flex flex-col card p-5 transition hover:-translate-y-0.5 hover:border-primary/40">
      <Link href={`/routines/${r.id}`} className="flex-1">
        {r.assigned_by && (
          <span className="mb-1 inline-block rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary ring-1 ring-primary/30">
            <GraduationCap
              aria-hidden="true"
              size={18}
              className="inline-block align-text-bottom"
            />{" "}
            {t("dash.fromCoach")}
          </span>
        )}
        <h3 className="text-lg font-semibold group-hover:text-primary">{r.name}</h3>
        {r.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{r.description}</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {dayTypes.length === 0 ? (
            <span className="text-xs text-faint">{t("dash.noDays")}</span>
          ) : (
            dayTypes.map((d) => (
              <span
                key={d}
                className="rounded-md bg-surface2 px-2 py-1 text-xs font-medium text-muted"
              >
                {DAY_TYPE_LABELS[d]}
              </span>
            ))
          )}
        </div>
      </Link>

      <div className="mt-4">
        <StartRoutineButton routineId={r.id} days={r.routine_days} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-xs">
        <form action={duplicateRoutine}>
          <input type="hidden" name="id" value={r.id} />
          <button type="submit" className="text-muted transition hover:text-primary">
            {t("dash.duplicate")}
          </button>
        </form>
        {folders.length > 0 && (
          <form action={setRoutineFolder} className="flex items-center gap-1">
            <input type="hidden" name="routine_id" value={r.id} />
            <select
              name="folder_id"
              defaultValue={r.folder_id ?? ""}
              className="rounded-md border border-line bg-canvas px-1.5 py-1 text-xs text-muted focus:outline-none"
            >
              <option value="">{t("dash.withoutFolder")}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button type="submit" className="text-muted transition hover:text-primary">
              ↦
            </button>
          </form>
        )}
        <form action={deleteRoutine} className="ml-auto">
          <input type="hidden" name="id" value={r.id} />
          <ConfirmButton
            message={t("confirm.routine")}
            confirmLabel={t("common.delete")}
            cancelLabel={t("common.cancel")}
            className="text-faint transition hover:text-danger"
          >
            {t("common.delete")}
          </ConfirmButton>
        </form>
      </div>
    </div>
  );
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    { t, lang },
    unit,
  ] = await Promise.all([supabase.auth.getUser(), getT(), getUnit()]);
  if (!user) redirect("/login");
  const loc = lang === "en" ? "en-GB" : "nl-BE";
  const now = new Date();
  const today = gymDay(now);
  const week = trainingWeek(today);

  const [
    { data: routines },
    { data: folders },
    sessions,
    { data: profile },
    { data: totalsRows },
    { data: active },
    { data: changes, error: calendarError },
  ] = await Promise.all([
    supabase
      .from("routines")
      .select(
        "id, name, description, created_at, folder_id, assigned_by, rotate_days,routine_days(id, name, day_type, day_order, weekday)",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("routine_folders")
      .select("id, name")
      .eq("user_id", user.id)
      .order("position")
      .order("name"),
    allPages((from, to) =>
      supabase
        .from("workout_sessions")
        .select("id, day_id, day_name, performed_at")
        .eq("user_id", user.id)
        .not("completed_at", "is", null)
        .order("performed_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    supabase.from("profiles").select("role, display_name").eq("id", user.id).maybeSingle(),
    supabase.rpc("user_workout_totals"),
    supabase
      .from("workout_sessions")
      .select("id, day_id, day_name, performed_at")
      .eq("user_id", user.id)
      .is("completed_at", null)
      .order("performed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("routine_calendar").select("routine_id,moves"),
  ]);
  const isCoach = profile?.role === "coach";
  const dates = (sessions ?? []).map((s) => gymDay(s.performed_at));
  const streak = trainingStreak(new Set(dates), today);
  const thisWeek = dates.filter((d) => week.includes(d)).length;
  const totals = totalsRows?.[0];
  const totalWorkouts = Number(totals?.workouts ?? dates.length);
  let totalSets = Number(totals?.sets ?? 0);
  let totalVolume = Number(totals?.volume ?? 0);
  if (!totals) {
    const { data } = await supabase
      .from("workout_sessions")
      .select(
        "workout_sets(measurement,left_reps,right_reps,elapsed_s,distance_m,weight,reps,completed,unilateral)",
      )
      .eq("user_id", user.id)
      .not("completed_at", "is", null);
    for (const session of data ?? []) {
      const sets = session.workout_sets.filter((s) => s.completed);
      totalSets += sets.length;
      totalVolume += volumeOf(sets);
    }
  }

  const firstName = profile?.display_name?.trim().split(/\s+/)[0] ?? "";
  const hour = Number(
    now.toLocaleString("nl-BE", { hour: "2-digit", hourCycle: "h23", timeZone: gymZone }),
  );
  const greetKey =
    hour < 6
      ? "greet.night"
      : hour < 12
        ? "greet.morning"
        : hour < 18
          ? "greet.afternoon"
          : "greet.evening";
  const stats = [
    { label: t("dash.workouts"), value: totalWorkouts, href: "/history" },
    { label: t("dash.setsLogged"), value: totalSets.toLocaleString(loc), href: "/progress" },
    {
      label: t("dash.totalVolume"),
      value: Math.round(displayKg(totalVolume, unit)).toLocaleString(loc) + " " + unit,
      href: "/stats",
    },
    { label: t("dash.streak"), value: streak, href: "/achievements" },
  ];
  const all = (routines as RoutineRow[]) ?? [];
  const plans = all
    .filter((r) => !r.rotate_days)
    .flatMap((r) => r.routine_days.map((d) => ({ ...d, routine: r })));
  const dated = all.flatMap((r) =>
    calendar(
      { ...r, created_at: r.created_at ? gymDay(r.created_at) : undefined },
      (changes as Exceptions[] | null)?.find((row) => row.routine_id === r.id)?.moves,
      [],
      today,
    ).filter((e) => week.includes(e.date)),
  );
  const onDate = (when: string) =>
    plans.filter((d) =>
      d.day_type === "rest"
        ? d.weekday === week.indexOf(when)
        : dated.some((e) => e.day === d.id && e.date === when),
    );
  const scheduled = onDate(today);
  const doneToday = new Set(sessions?.filter((_, i) => dates[i] === today).map((s) => s.day_id));
  const upcoming = scheduled.filter(
    (d) => d.day_type !== "rest" && d.id !== active?.day_id && !doneToday.has(d.id),
  );
  for (const routine of all.filter((r) => r.rotate_days)) {
    const d = nextDay(routine.routine_days, sessions);
    if (
      !d ||
      routine.routine_days.some((day) => day.id === active?.day_id || doneToday.has(day.id))
    )
      continue;
    upcoming.push({ ...d, routine });
  }
  const plan = upcoming[0];
  const last = sessions?.[0];
  const finishedToday = dates[0] === today;
  const repeat = !plan && !scheduled.length && last && dates[0] !== today;
  const headline =
    active?.day_name ??
    plan?.name ??
    (repeat ? last.day_name : null) ??
    (dates[0] === today ? t("home.finished") : scheduled.length ? t("home.rest") : t("home.free"));
  const label = active
    ? t("wk.inProgress")
    : plan
      ? (plan.routine.rotate_days ? (lang === "en" ? "Up next · " : "Volgende · ") : "") +
        plan.routine.name
      : repeat
        ? t("home.last")
        : t("plan.today");
  const startDay = (d: typeof plan, primary: boolean) => (
    <form action={startWorkout}>
      <input type="hidden" name="routine_id" value={d.routine.id} />
      <input type="hidden" name="day_id" value={d.id} />
      <input type="hidden" name="day_name" value={d.name} />
      <Submit className={primary ? "hero-action" : "btn-ghost text-sm"}>
        {t("routine.start")} →
      </Submit>
    </form>
  );
  const free = (primary: boolean) => (
    <form action={startEmptyWorkout}>
      <input type="hidden" name="day_name" value={t("home.free")} />
      <Submit className={primary ? "hero-action" : "min-h-11 text-sm font-medium text-primary"}>
        {primary ? t("wk.startWorkout") + " →" : "+ " + t("home.free")}
      </Submit>
    </form>
  );
  const folderList = folders ?? [];
  const sections = [
    ...folderList.map((f) => ({
      id: f.id as string | null,
      name: f.name,
      items: all.filter((r) => r.folder_id === f.id),
      deletable: true,
    })),
    {
      id: null as string | null,
      name: t("dash.withoutFolder"),
      items: all.filter((r) => !r.folder_id),
      deletable: false,
    },
  ].filter((s) => s.items.length > 0 || s.deletable);

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <p className="text-sm font-medium text-muted first-letter:uppercase">
          {now.toLocaleDateString(loc, {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: gymZone,
          })}
        </p>
        <h1 className="mt-1 mb-5 text-3xl font-bold break-words">
          {t(greetKey)}
          {firstName && ", " + firstName}
        </h1>
        <CoachUpdates user={user.id} en={lang === "en"} unit={unit} />
        <OfflineAccess />
        {calendarError && (
          <p role="alert" className="mb-3 text-sm text-warning">
            {lang === "en"
              ? "Changes could not be loaded. Showing your usual weekdays."
              : "Wijzigingen konden niet laden. Je ziet de vaste weekdagen."}
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <section className="training-hero">
            <WeightArt />
            <div className="relative flex h-full w-[68%] flex-col items-start">
              <p className="max-w-full truncate text-xs font-semibold tracking-widest text-blue-200 uppercase">
                {label}
              </p>
              <h2 className="mt-2 mb-5 text-3xl font-bold leading-tight break-words sm:text-4xl">
                {headline}
              </h2>
              <div className="mt-auto">
                {active ? (
                  <Link className="hero-action" href={`/workout/${active.id}`}>
                    {t("home.resume")} →
                  </Link>
                ) : plan ? (
                  startDay(plan, true)
                ) : repeat ? (
                  <form action={repeatWorkout}>
                    <input type="hidden" name="id" value={last.id} />
                    <Submit className="hero-action">{t("hist.repeat")} →</Submit>
                  </form>
                ) : finishedToday && last ? (
                  <Link className="hero-action" href={`/workout/${last.id}/done`}>
                    {t("log.summary")} →
                  </Link>
                ) : scheduled.length ? (
                  <Link className="hero-action" href="/progress">
                    {t("nav.progress")} →
                  </Link>
                ) : (
                  free(true)
                )}
              </div>
            </div>
          </section>
          <section className="card-flat flex flex-col justify-center px-4 py-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{t("dash.thisWeek")}</h2>
              <Link className="py-2 text-sm font-semibold text-primary" href="/history">
                {thisWeek} {thisWeek === 1 ? "workout" : "workouts"} →
              </Link>
            </div>
            <div className="my-3 grid grid-cols-7 gap-1">
              {week.map((date) => {
                const session = sessions?.[dates.indexOf(date)];
                const day = onDate(date).find((d) => d.day_type !== "rest");
                const d = new Date(date);
                const content = (
                  <>
                    <span className="text-xs text-muted">
                      {d.toLocaleDateString(loc, { weekday: "short", timeZone: "UTC" }).slice(0, 2)}
                    </span>
                    <span
                      className={`grid size-8 place-items-center rounded-full text-sm font-semibold ${session ? "bg-primary text-primary-fg" : date === today ? "ring-2 ring-primary" : ""}`}
                    >
                      {d.getUTCDate()}
                    </span>
                    <span
                      className={`size-1 rounded-full ${day && !session ? "bg-primary" : ""}`}
                    />
                  </>
                );
                const cls = "flex flex-col items-center gap-1 rounded-xl py-1";
                const href = session
                  ? "/workout/" + session.id + "/done"
                  : day
                    ? "/routines/" + day.routine.id
                    : null;
                return href ? (
                  <Link
                    key={date}
                    href={href}
                    className={cls + " hover:bg-surface2"}
                    aria-label={date + " " + (session?.day_name ?? day?.name)}
                  >
                    {content}
                  </Link>
                ) : (
                  <div key={date} className={cls}>
                    {content}
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full bg-primary" />
                {t("home.done")}
              </span>
              <span className="flex items-center gap-1.5">
                <i className="size-1 rounded-full bg-primary" />
                {t("home.planned")}
              </span>
              <Link href="/stats" className="font-semibold text-primary">
                {t("nav.stats")} →
              </Link>
            </div>
            <Link
              href="/planning"
              className="mt-3 flex min-h-11 items-center justify-between rounded-xl bg-primary/10 px-3 text-sm font-semibold text-primary"
            >
              <span>{lang === "en" ? "Plan & compare" : "Plannen en vergelijken"}</span>
              <span aria-hidden="true">→</span>
            </Link>
          </section>
        </div>
        {upcoming.slice(active ? 0 : 1).map((d) => (
          <div key={d.id} className="mt-3 flex items-center justify-between gap-2 card-flat p-3">
            <span className="truncate">{d.name}</span>
            {startDay(d, false)}
          </div>
        ))}
        <div className="my-2 flex flex-wrap items-center justify-between gap-2">
          {(active || plan || repeat || finishedToday || scheduled.length > 0) && free(false)}
          <Link
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"
            href="/templates"
          >
            {t("nav.programs")} →
          </Link>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-3">
          <Link
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-2 text-sm font-semibold text-primary"
            href="/progress?view=map&range=7d"
            prefetch={false}
          >
            <PersonStanding size={19} />
            {lang === "en" ? "Muscle map" : "Spierkaart"}
          </Link>
          <Link
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-2 text-sm font-semibold text-primary"
            href="/progress?view=coach"
            prefetch={false}
          >
            <Activity size={19} />
            {lang === "en" ? "Training coach" : "Trainingscoach"}
          </Link>
        </div>
        {totalWorkouts > 0 && (
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stats.map((s) => (
              <Link key={s.href} href={s.href} className="card-flat p-3 hover:border-primary">
                <p className="text-lg font-bold tabular-nums sm:text-xl">{s.value}</p>
                <p className="text-xs text-muted">{s.label}</p>
              </Link>
            ))}
          </div>
        )}
        <h2 className="mb-3 text-xl font-bold">{t("dash.title")}</h2>
        <Link
          href="/start"
          className="card-flat mb-3 flex min-h-14 items-center justify-between gap-2 p-4 text-sm"
        >
          <span>
            <strong className="block text-base text-primary">
              {lang === "en" ? "Quick start" : "Snelle start"}
            </strong>
            {lang === "en"
              ? "Build a routine around your days, time and equipment."
              : "Maak een schema op basis van je dagen, tijd en materiaal."}
          </span>
          <span className="text-xl text-primary">→</span>
        </Link>
        {/* Nieuw schema (inklapbaar zodat het dashboard rustig blijft) */}
        <details className="group mb-4 overflow-hidden card-flat">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-semibold">
            <span>+ {t("dash.newSchema")}</span>
            <span className="text-faint transition group-open:rotate-180">⌄</span>
          </summary>
          <form action={createRoutine} className="flex flex-col gap-3 px-5 pb-5 sm:flex-row">
            <input name="name" required placeholder={t("dash.namePh")} className="flex-1 input" />
            <input name="description" placeholder={t("dash.descPh")} className="flex-1 input" />
            <button type="submit" className="btn-primary">
              {t("dash.create")}
            </button>
          </form>
        </details>

        {all.length === 0 ? (
          <div className="card-flat p-6 text-center">
            <h2 className="mt-2 text-xl font-bold">{t("onb.title")}</h2>
            <p className="mt-1 text-sm text-muted">{t("onb.sub")}</p>
            <div className="mt-4 grid gap-3 text-left sm:grid-cols-3">
              {[t("onb.step1"), t("onb.step2"), t("onb.step3")].map((step, i) => (
                <div key={i} className="rounded-xl border border-line bg-canvas p-3">
                  <div className="mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-fg">
                    {i + 1}
                  </div>
                  <p className="text-sm text-muted">{step}</p>
                </div>
              ))}
            </div>
            <div className="mt-5">
              <Link href="/start" className="inline-block btn-primary px-6 py-3">
                {lang === "en" ? "Build my first routine" : "Mijn eerste schema maken"}
              </Link>
              <p className="mt-2 text-xs text-faint">{t("onb.or")}</p>
            </div>
            {isCoach && (
              <div className="mt-5 rounded-xl border border-primary/40 bg-primary/5 p-4 text-left">
                <p className="text-sm font-medium">
                  <GraduationCap
                    aria-hidden="true"
                    size={18}
                    className="inline-block align-text-bottom"
                  />{" "}
                  {t("onb.coachTitle")}
                </p>
                <p className="mt-1 text-xs text-muted">{t("onb.coachSub")}</p>
                <Link
                  href="/coach"
                  className="mt-3 inline-block btn-primary rounded-lg px-4 py-2 text-sm"
                >
                  {t("onb.coachCta")}
                </Link>
              </div>
            )}
          </div>
        ) : folderList.length === 0 ? (
          /* Geen mappen: gewoon een nette lijst */
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {all.map((r) => (
                <RoutineCard key={r.id} r={r} folders={folderList} t={t} />
              ))}
            </div>
            {all.length >= 2 && (
              <details className="group mt-6 card-flat">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-muted">
                  <span>
                    <FolderPlus
                      aria-hidden="true"
                      size={18}
                      className="inline-block align-text-bottom"
                    />{" "}
                    {t("dash.addFolder")}
                  </span>
                  <span className="text-faint transition group-open:rotate-180">⌄</span>
                </summary>
                <div className="px-4 pb-4">
                  <p className="mb-2 text-xs text-faint">{t("dash.foldersHint")}</p>
                  <form action={createFolder} className="flex gap-2">
                    <input
                      name="name"
                      required
                      placeholder={t("dash.folderPh")}
                      className="flex-1 input py-2 text-sm"
                    />
                    <button type="submit" className="btn-primary px-4 py-2 text-sm">
                      {t("dash.addFolder")}
                    </button>
                  </form>
                </div>
              </details>
            )}
          </>
        ) : (
          /* Met mappen: groepeer netjes */
          <div className="space-y-8">
            {sections.map((section) => (
              <div key={section.id ?? "none"}>
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="font-semibold text-muted">{section.name}</h2>
                  <span className="text-xs text-faint">{section.items.length}</span>
                  {section.deletable && (
                    <form action={deleteFolder} className="ml-auto">
                      <input type="hidden" name="id" value={section.id!} />
                      <ConfirmButton
                        message={t("confirm.folder")}
                        confirmLabel={t("common.delete")}
                        cancelLabel={t("common.cancel")}
                        className="text-xs text-faint transition hover:text-danger"
                      >
                        {t("dash.deleteFolder")}
                      </ConfirmButton>
                    </form>
                  )}
                </div>
                {section.items.length === 0 ? (
                  <p className="text-sm text-faint">{t("dash.folderEmpty")}</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {section.items.map((r) => (
                      <RoutineCard key={r.id} r={r} folders={folderList} t={t} />
                    ))}
                  </div>
                )}
              </div>
            ))}

            <details className="group card-flat">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-muted">
                <span>
                  <FolderPlus
                    aria-hidden="true"
                    size={18}
                    className="inline-block align-text-bottom"
                  />{" "}
                  {t("dash.addFolder")}
                </span>
                <span className="text-faint transition group-open:rotate-180">⌄</span>
              </summary>
              <div className="px-4 pb-4">
                <form action={createFolder} className="flex gap-2">
                  <input
                    name="name"
                    required
                    placeholder={t("dash.folderPh")}
                    className="flex-1 input py-2 text-sm"
                  />
                  <button type="submit" className="btn-primary px-4 py-2 text-sm">
                    {t("dash.addFolder")}
                  </button>
                </form>
              </div>
            </details>
          </div>
        )}
      </main>
    </>
  );
}

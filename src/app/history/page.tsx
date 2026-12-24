import { redirect } from "next/navigation";
import { describeSet, isStandard, type Measurement } from "@/lib/measurement";
import { displayKg } from "@/lib/units";
import { expandSearchTerms } from "@/lib/exerciseSearch";
import { allPages } from "@/lib/pages";
import { ClipboardList, Ellipsis } from "lucide-react";
import { gymZone, volumeOf, gymDay, shiftDay } from "@/lib/training";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { getT, getUnit } from "@/lib/serverLang";
import { deleteSession, repeatWorkout } from "@/app/workout/actions";
import { toggleShared } from "@/app/social/actions";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    days?: string;
    state?: string;
    n?: string;
  }>;
}) {
  const params = await searchParams;
  const query = String(params.q ?? "")
    .trim()
    .toLowerCase();
  const days = ["7", "30", "90", "365"].includes(params.days ?? "") ? Number(params.days) : 0;
  const since = days ? shiftDay(gymDay(new Date()), 1 - days) : null;
  const state = String(params.state ?? "");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { t, lang } = await getT();
  const unit = await getUnit();
  const loc = lang === "en" ? "en-US" : "nl-NL";

  // Alleen zoeken op tekst heeft je volledige historie nodig. Anders per deel.
  const step = 30;
  const size = Math.min(3000, Math.max(step, Math.floor(Number(params.n)) || step));
  const load = (from: number, to: number) => {
    let request = supabase
      .from("workout_sessions")
      .select(
        "id, day_name, performed_at, notes, duration_seconds, shared, completed_at, workout_sets(measurement,left_reps,right_reps,elapsed_s,distance_m,set_type,reps, weight, unilateral, completed,exercise_name)",
      )
      .eq("user_id", user.id);
    // Marge rond middernacht; hieronder volgt de exacte lokale datum.
    if (since) request = request.gte("performed_at", shiftDay(since, -1) + "T00:00:00Z");
    if (state === "done") request = request.not("completed_at", "is", null);
    if (state === "open") request = request.is("completed_at", null);
    return request.order("performed_at", { ascending: false }).order("id").range(from, to);
  };
  let history;
  let more = false;
  if (query) history = await allPages(load);
  else {
    const { data } = await load(0, size).throwOnError();
    more = (data ?? []).length > size;
    history = (data ?? []).slice(0, size);
  }

  const en = lang === "en";
  const terms = [query, ...expandSearchTerms(query)];
  const sessions = history.filter(
    (s) =>
      (!since || gymDay(s.performed_at) >= since) &&
      (state === "done" ? !!s.completed_at : state === "open" ? !s.completed_at : true) &&
      (!query ||
        [s.day_name, s.notes, ...(s.workout_sets ?? []).map((st) => st.exercise_name)].some(
          (text) => text && terms.some((term) => text.toLowerCase().includes(term)),
        )),
  );
  const filtered = Boolean(query || days || state);
  const next = new URLSearchParams();
  if (days) next.set("days", String(days));
  if (state) next.set("state", state);
  next.set("n", String(size + step));
  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 flex flex-wrap gap-2 items-center justify-between">
          <h1 className="text-3xl font-bold">{t("hist.title")}</h1>
          <Link
            href="/progress"
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-fg transition hover:border-primary hover:text-primary"
          >
            {t("hist.progress")}
          </Link>
        </div>

        <form className="card-flat mb-4 space-y-3 p-3" action="/history">
          <input
            type="search"
            name="q"
            className="input"
            defaultValue={params.q}
            aria-label={en ? "Search history" : "Zoek in historiek"}
            placeholder={en ? "Workout, exercise or note" : "Training, oefening of notitie"}
          />
          <div className="flex flex-wrap gap-2">
            <select
              name="days"
              className="input min-w-0 flex-1"
              defaultValue={String(days)}
              aria-label={en ? "Period" : "Periode"}
            >
              <option value="0">{en ? "All dates" : "Altijd"}</option>
              {[7, 30, 90, 365].map((n) => (
                <option key={n} value={n}>
                  {n} {en ? "days" : "dagen"}
                </option>
              ))}
            </select>
            <select
              name="state"
              className="input min-w-0 flex-1"
              defaultValue={state}
              aria-label="Status"
            >
              <option value="">{en ? "All" : "Alle"}</option>
              <option value="done">{en ? "Done" : "Afgerond"}</option>
              <option value="open">{en ? "Active" : "Bezig"}</option>
            </select>
            <button className="btn-primary">{en ? "Search" : "Zoek"}</button>
          </div>
          {filtered && (
            <Link href="/history" className="text-sm text-primary">
              {sessions.length}
              {more ? "+" : ""} {en ? "results · Reset" : "resultaten · Wis filters"}
            </Link>
          )}
        </form>
        {sessions.length === 0 && filtered ? (
          <p className="py-5 text-muted">
            {en ? "No matches." : "Geen trainingen voor deze filters."}
          </p>
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={<ClipboardList size={32} />}
            title={t("hist.empty")}
            action={
              <Link href="/dashboard" className="btn-primary inline-block px-5 py-2.5 text-sm">
                {t("err.home")}
              </Link>
            }
          />
        ) : (
          <div className="space-y-3">
            {sessions.map((s) => {
              const sets = (s.workout_sets ?? []).filter((st) => st.completed) as (Measurement & {
                set_type: string;
                exercise_name: string | null;
                reps: number | null;
                weight: number | null;
                unilateral: boolean | null;
              })[];
              const volume = displayKg(volumeOf(sets), unit);
              const work = displayKg(
                volumeOf(sets.filter((row) => row.set_type !== "warmup")),
                unit,
                1,
              );
              const date = new Date(s.performed_at).toLocaleDateString(loc, {
                weekday: "short",
                timeZone: gymZone,
                day: "numeric",
                month: "short",
                year: "numeric",
              });
              return (
                <div key={s.id} className="flex items-center justify-between gap-3 card-flat p-4">
                  <Link
                    href={`/workout/${s.id}${s.completed_at ? "/done" : ""}`}
                    className="min-w-0 flex-1"
                  >
                    <p className="font-semibold">
                      {s.day_name ?? "Workout"}
                      {!s.completed_at && (
                        <span className="ml-2 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning ring-1 ring-warning/30">
                          {t("hist.inProgress")}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-muted">{date}</p>
                    <p className="mt-1 text-xs text-faint">
                      {sets.length} {t("hist.sets")} · {Math.round(volume).toLocaleString(loc)}{" "}
                      {unit}
                      {/* Werkvolume alleen als opwarmsets een verschil maken. */}
                      {Math.round(work) !== Math.round(volume) &&
                        ` (${Math.round(work).toLocaleString(loc)} ${en ? "working" : "werkvolume"})`}
                      {s.duration_seconds
                        ? ` · ${Math.round(s.duration_seconds / 60)} ${t("hist.min")}`
                        : ""}
                    </p>
                    <p className="mt-2 line-clamp-2 text-sm text-muted">
                      {[...new Set(sets.map((set) => set.exercise_name).filter(Boolean))].join(
                        " · ",
                      )}
                    </p>
                    {sets.some((r) => !isStandard(r)) && (
                      <p className="mt-1 line-clamp-2 text-sm text-primary">
                        {sets
                          .filter((r) => !isStandard(r))
                          .map((r) => describeSet(r, unit, en))
                          .join(" · ")}
                      </p>
                    )}
                    {s.notes && <p className="mt-2 line-clamp-2 text-xs text-faint">{s.notes}</p>}
                  </Link>
                  <div className="history-tools flex shrink-0 items-center gap-1">
                    {s.completed_at ? (
                      <form action={repeatWorkout}>
                        <input type="hidden" name="id" value={s.id} />
                        <button
                          type="submit"
                          className="rounded-lg border border-line px-3 text-xs font-medium text-fg transition hover:border-primary hover:text-primary"
                        >
                          ↻ {t("hist.repeat")}
                        </button>
                      </form>
                    ) : (
                      <Link className="btn-primary text-sm" href={`/workout/${s.id}`}>
                        {t("wk.resume")}
                      </Link>
                    )}
                    <details className="relative">
                      <summary
                        aria-label={
                          (en ? "Options · " : "Opties · ") +
                          (s.day_name ?? "Workout") +
                          " · " +
                          date
                        }
                        className="grid size-11 cursor-pointer list-none place-items-center rounded-xl text-muted hover:bg-surface2 [&::-webkit-details-marker]:hidden"
                      >
                        <Ellipsis aria-hidden="true" size={20} />
                      </summary>
                      <div className="absolute right-0 z-20 mt-1 flex w-max min-w-40 flex-col rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow-lg)]">
                        {s.completed_at && (
                          <form action={toggleShared}>
                            <input type="hidden" name="id" value={s.id} />
                            <button
                              type="submit"
                              title={t("hist.sharedHint")}
                              className="w-full rounded-lg text-left text-sm hover:bg-surface2"
                            >
                              {s.shared
                                ? en
                                  ? "Make private"
                                  : "Privé maken"
                                : en
                                  ? "Share with followers"
                                  : "Delen met volgers"}
                            </button>
                          </form>
                        )}
                        <form action={deleteSession}>
                          <input type="hidden" name="id" value={s.id} />
                          <ConfirmButton
                            message={t("confirm.workout")}
                            confirmLabel={t("common.delete")}
                            cancelLabel={t("common.cancel")}
                            className="w-full rounded-lg text-left text-sm text-danger hover:bg-surface2"
                          >
                            {t("common.delete")}
                          </ConfirmButton>
                        </form>
                      </div>
                    </details>
                  </div>
                </div>
              );
            })}
            {more && (
              <Link
                href={"/history?" + next}
                scroll={false}
                prefetch={false}
                className="flex min-h-12 items-center justify-center rounded-xl bg-primary/10 text-sm font-semibold text-primary"
              >
                {en ? "Show older workouts" : "Toon oudere trainingen"}
              </Link>
            )}
          </div>
        )}
      </main>
    </>
  );
}

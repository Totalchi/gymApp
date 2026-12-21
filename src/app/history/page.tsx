import { redirect } from "next/navigation";
import { describeSet, isStandard, type Measurement } from "@/lib/measurement";
import { displayKg } from "@/lib/units";
import { expandSearchTerms } from "@/lib/exerciseSearch";
import { allPages } from "@/lib/pages";
import { ClipboardList } from "lucide-react";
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
  searchParams: Promise<{ q?: string; days?: string; state?: string }>;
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

  const history = await allPages((from, to) =>
    supabase
      .from("workout_sessions")
      .select(
        "id, day_name, performed_at, notes, duration_seconds, shared, completed_at, workout_sets(measurement,left_reps,right_reps,elapsed_s,distance_m,set_type,reps, weight, unilateral, completed,exercise_name)",
      )
      .eq("user_id", user.id)
      .order("performed_at", { ascending: false })
      .order("id")
      .range(from, to),
  );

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
          {(query || days > 0 || state) && (
            <Link href="/history" className="text-sm text-primary">
              {sessions.length} {en ? "results · Reset" : "resultaten · Wis filters"}
            </Link>
          )}
        </form>
        {sessions.length === 0 && history.length > 0 ? (
          <p className="py-5 text-muted">
            {en ? "No matches." : "Geen trainingen voor deze filters."}
          </p>
        ) : !sessions || sessions.length === 0 ? (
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
                        <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300 ring-1 ring-amber-500/30">
                          {t("hist.inProgress")}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-muted">{date}</p>
                    <p className="mt-1 text-xs text-faint">
                      {sets.length} {t("hist.sets")} · {Math.round(volume).toLocaleString(loc)}{" "}
                      {unit} {en ? "total" : "totaal"} ·{" "}
                      {displayKg(
                        volumeOf(sets.filter((row) => row.set_type !== "warmup")),
                        unit,
                        1,
                      ).toLocaleString(loc)}{" "}
                      {unit} {en ? "working" : "werkvolume"}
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
                  <div className="history-tools flex shrink-0 flex-col items-end">
                    {s.completed_at ? (
                      <>
                        <form action={repeatWorkout}>
                          <input type="hidden" name="id" value={s.id} />
                          <button
                            type="submit"
                            className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-fg transition hover:border-primary hover:text-primary"
                          >
                            ↻ {t("hist.repeat")}
                          </button>
                        </form>
                        <form action={toggleShared}>
                          <input type="hidden" name="id" value={s.id} />
                          <button
                            type="submit"
                            title={t("hist.sharedHint")}
                            className="text-xs text-muted transition hover:text-fg"
                          >
                            {s.shared ? t("hist.shared") : t("hist.private")}
                          </button>
                        </form>
                      </>
                    ) : (
                      <Link className="btn-primary text-sm" href={`/workout/${s.id}`}>
                        {t("wk.resume")}
                      </Link>
                    )}
                    <form action={deleteSession}>
                      <input type="hidden" name="id" value={s.id} />
                      <ConfirmButton
                        message={t("confirm.workout")}
                        confirmLabel={t("common.delete")}
                        cancelLabel={t("common.cancel")}
                        className="text-xs text-faint transition hover:text-danger"
                      >
                        {t("common.delete")}
                      </ConfirmButton>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}

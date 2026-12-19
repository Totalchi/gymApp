import { ClipboardList } from "lucide-react";
import { gymZone, volumeOf } from "@/lib/training";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { getT, getUnit } from "@/lib/serverLang";
import { deleteSession, repeatWorkout } from "@/app/workout/actions";
import { toggleShared } from "@/app/social/actions";
import { EmptyState } from "@/components/EmptyState";
import { ConfirmButton } from "@/components/ConfirmButton";

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { t, lang } = await getT();
  const unit = await getUnit();
  const loc = lang === "en" ? "en-US" : "nl-NL";

  const { data: sessions } = await supabase
    .from("workout_sessions")
    .select(
      "id, day_name, performed_at, notes, duration_seconds, shared, completed_at, workout_sets(reps, weight, unilateral, completed,exercise_name)",
    )
    .eq("user_id", user?.id ?? "")
    .order("performed_at", { ascending: false });

  return (
    <>
      <Header email={user?.email} />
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

        {!sessions || sessions.length === 0 ? (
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
              const sets = (s.workout_sets ?? []).filter((st) => st.completed) as {
                exercise_name: string | null;
                reps: number | null;
                weight: number | null;
                unilateral: boolean | null;
              }[];
              const volume = volumeOf(sets);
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
                      {unit} {t("hist.volume")}
                      {s.duration_seconds
                        ? ` · ${Math.round(s.duration_seconds / 60)} ${t("hist.min")}`
                        : ""}
                    </p>
                    <p className="mt-2 line-clamp-2 text-sm text-muted">
                      {[...new Set(sets.map((set) => set.exercise_name).filter(Boolean))].join(
                        " · ",
                      )}
                    </p>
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

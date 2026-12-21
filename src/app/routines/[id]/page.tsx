import { CoachUpdates } from "@/components/CoachUpdates";
import { getUnit } from "@/lib/serverLang";
import { ProgramEditor } from "@/components/ProgramEditor";
import { gymDay } from "@/lib/training";
import { GraduationCap } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { setRotation } from "@/app/routines/actions";
import { RoutineDays } from "@/components/RoutineDays";
import { AddDayForm } from "@/components/AddDayForm";
import { getT } from "@/lib/serverLang";
import type { RoutineDayWithExercises } from "@/lib/types";

export default async function RoutinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { t, lang } = await getT();
  const en = lang === "en";

  const { data: routine } = await supabase
    .from("routines")
    .select("id, name, description, user_id,rotate_days")
    .eq("id", id)
    .single();

  if (!routine) notFound();

  // Bewerkt de coach hier het schema van een cliënt? (niet de eigenaar)
  const isCoachEditing = !!user && routine.user_id !== user.id;
  let clientName: string | null = null;
  if (isCoachEditing) {
    const { data: clientProfile } = await supabase
      .from("profiles")
      .select("display_name, username")
      .eq("id", routine.user_id)
      .maybeSingle();
    clientName =
      clientProfile?.display_name ||
      (clientProfile?.username ? `@${clientProfile.username}` : t("coach.theClient"));
  }
  const backHref = isCoachEditing ? `/coach/${routine.user_id}` : "/dashboard";

  const { data: daysRaw } = await supabase
    .from("routine_days")
    .select("*, routine_exercises(*, exercise:exercises(*))")
    .eq("routine_id", id)
    .order("day_order")
    .order("id");

  const program = isCoachEditing
    ? null
    : (
        await supabase
          .from("routine_programs")
          .select("revision,start_day,weeks")
          .eq("routine_id", id)
          .maybeSingle()
          .throwOnError()
      ).data;
  const days: RoutineDayWithExercises[] = (daysRaw ?? []).map((d) => ({
    ...d,
    exercises: [...(d.routine_exercises ?? [])].sort(
      (a, b) => a.position - b.position || a.id.localeCompare(b.id),
    ),
  }));

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link href={backHref} className="text-sm text-muted hover:text-fg">
          {isCoachEditing ? `← ${t("coach.title")}` : t("routine.backToSchemas")}
        </Link>
        <CoachUpdates
          user={routine.user_id}
          routine={id}
          coach={isCoachEditing}
          en={en}
          unit={await getUnit()}
        />
        {isCoachEditing && (
          <div className="mt-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm">
            <GraduationCap
              aria-hidden="true"
              size={18}
              className="inline-block align-text-bottom"
            />{" "}
            {t("coach.editingFor")} <strong>{clientName}</strong> — {t("coach.editingHint")}
          </div>
        )}
        <div className="mb-6 mt-2">
          <h1 className="text-3xl font-bold">{routine.name}</h1>
          {routine.description && <p className="mt-1 text-muted">{routine.description}</p>}
        </div>

        {!isCoachEditing && (
          <ProgramEditor
            key={id}
            today={gymDay(new Date())}
            routine={id}
            days={days}
            program={program}
          />
        )}
        {!isCoachEditing && (
          <form
            key={routine.rotate_days ? "sequence" : "weekdays"}
            action={setRotation}
            className="card-flat mb-4 p-4"
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="rotate" value={routine.rotate_days ? "no" : "yes"} />
            <h2 className="font-bold">
              {routine.rotate_days
                ? en
                  ? "In sequence"
                  : "Vaste volgorde"
                : en
                  ? "Weekly plan"
                  : "Weekplanning"}
            </h2>
            <p className="my-2 text-sm text-muted">
              {routine.rotate_days
                ? en
                  ? "Today suggests the next training day after your last completed one. Rest days are skipped."
                  : "Vandaag toont de volgende trainingsdag na je laatste afgeronde dag. Rustdagen worden overgeslagen."
                : en
                  ? "Use weekdays, or rotate through the workouts at your own pace."
                  : "Gebruik vaste weekdagen of volg de trainingen op je eigen tempo."}
            </p>
            <button className="btn-ghost w-full" type="submit">
              {routine.rotate_days
                ? en
                  ? "Use weekdays"
                  : "Gebruik weekdagen"
                : en
                  ? "Follow in order"
                  : "Volg vaste volgorde"}
            </button>
          </form>
        )}
        {days.length > 0 && <p className="mb-3 text-xs text-faint">{t("routine.tipReorder")}</p>}
        <RoutineDays days={days} routineId={routine.id} />

        <AddDayForm routineId={routine.id} />
      </main>
    </>
  );
}

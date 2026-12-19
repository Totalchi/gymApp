import { GraduationCap } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { RoutineDays } from "@/components/RoutineDays";
import { AddDayForm } from "@/components/AddDayForm";
import { getT } from "@/lib/serverLang";
import type { RoutineDayWithExercises } from "@/lib/types";

export default async function RoutinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { t } = await getT();

  const { data: routine } = await supabase
    .from("routines")
    .select("id, name, description, user_id")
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
    .select(
      "*, routine_exercises(*, exercise:exercises(*))",
    )
    .eq("routine_id", id)
    .order("day_order");

  const days: RoutineDayWithExercises[] = (daysRaw ?? []).map((d) => ({
    ...d,
    exercises: [...(d.routine_exercises ?? [])].sort(
      (a, b) => a.position - b.position,
    ),
  }));

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link
          href={backHref}
          className="text-sm text-muted hover:text-fg"
        >
          {isCoachEditing ? `← ${t("coach.title")}` : t("routine.backToSchemas")}
        </Link>
        {isCoachEditing && (
          <div className="mt-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 text-sm">
            <GraduationCap aria-hidden="true" size={18} className="inline-block align-text-bottom"/> {t("coach.editingFor")}{" "}
            <strong>{clientName}</strong> — {t("coach.editingHint")}
          </div>
        )}
        <div className="mb-6 mt-2">
          <h1 className="text-3xl font-bold">{routine.name}</h1>
          {routine.description && (
            <p className="mt-1 text-muted">{routine.description}</p>
          )}
        </div>

        {days.length > 0 && (
          <p className="mb-3 text-xs text-faint">{t("routine.tipReorder")}</p>
        )}
        <RoutineDays days={days} routineId={routine.id} />

        <AddDayForm routineId={routine.id} />
      </main>
    </>
  );
}

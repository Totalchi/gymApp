import { volumeOf, gymDay, trainingStreak } from "@/lib/training";
import { Lock, Award } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { getT } from "@/lib/serverLang";

interface Badge {
  metric: "workouts" | "streak" | "volume" | "sets";
  threshold: number;
}

const BADGES: Badge[] = [
  { metric: "workouts", threshold: 1 },
  { metric: "workouts", threshold: 10 },
  { metric: "workouts", threshold: 25 },
  { metric: "workouts", threshold: 50 },
  { metric: "workouts", threshold: 100 },
  { metric: "streak", threshold: 3 },
  { metric: "streak", threshold: 7 },
  { metric: "streak", threshold: 14 },
  { metric: "streak", threshold: 30 },
  { metric: "volume", threshold: 50000 },
  { metric: "volume", threshold: 250000 },
  { metric: "volume", threshold: 1000000 },
  { metric: "sets", threshold: 100 },
  { metric: "sets", threshold: 500 },
  { metric: "sets", threshold: 1000 },
];

export default async function AchievementsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { t } = await getT();

  const { data: sessions } = await supabase
    .from("workout_sessions")
    .select(
      "performed_at, workout_sets(measurement,left_reps,right_reps,elapsed_s,distance_m,weight, reps,completed,unilateral)",
    )
    .eq("user_id", user?.id ?? "")
    .not("completed_at", "is", null);
  const all = sessions ?? [];
  const totalWorkouts = all.length;
  const sets = all.flatMap((s) => s.workout_sets).filter((s) => s.completed);
  const totalSets = sets.length;
  const totalVolume = volumeOf(sets);
  const streak = trainingStreak(
    new Set(all.map((s) => gymDay(s.performed_at))),
    gymDay(new Date()),
  );
  const values = {
    workouts: totalWorkouts,
    streak,
    volume: totalVolume,
    sets: totalSets,
  };
  const fmt = (b: Badge) =>
    t(`ach.${b.metric}`).replace(
      "{n}",
      b.metric === "volume" ? b.threshold.toLocaleString() : String(b.threshold),
    );
  const badges = BADGES.map((b) => ({ ...b, earned: values[b.metric] >= b.threshold }));
  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-2xl px-4 py-8">
        <Link href="/dashboard" className="text-sm text-muted hover:text-fg">
          ← {t("nav.routines")}
        </Link>
        <h1 className="mb-1 mt-2 text-3xl font-bold">{t("ach.title")}</h1>
        <p className="mb-6 text-muted">
          {t("ach.subtitle")} · {earnedCount}/{badges.length} {t("ach.earned")}
        </p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {badges.map((b, i) => (
            <div
              key={i}
              className={`flex flex-col items-center rounded-2xl border p-4 text-center transition ${
                b.earned
                  ? "border-primary/40 bg-primary/5"
                  : "border-line bg-surface opacity-50 grayscale"
              }`}
            >
              <span className="text-3xl">
                {b.earned ? <Award className="text-primary" size={32} /> : <Lock size={30} />}
              </span>
              <span className="mt-1 text-sm font-medium">{fmt(b)}</span>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}

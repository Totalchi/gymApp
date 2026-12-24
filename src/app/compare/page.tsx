import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { createClient } from "@/lib/supabase/server";
import { getT, getUnit } from "@/lib/serverLang";
import { allPages } from "@/lib/pages";
import type { Attempt } from "@/lib/comparison";
import { Compare } from "./Compare";

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ exercise?: string }>;
}) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const [{ lang }, unit, params, raw, contexts] = await Promise.all([
    getT(),
    getUnit(),
    searchParams,
    allPages((a, b) =>
      db
        .from("workout_sets")
        .select(
          "session_id,exercise_id,exercise_name,weight,reps,unilateral,measurement,left_reps,right_reps,elapsed_s,distance_m,session:workout_sessions!inner(performed_at,user_id,completed_at)",
        )
        .eq("session.user_id", user.id)
        .not("session.completed_at", "is", null)
        .eq("completed", true)
        .neq("set_type", "warmup")
        .order("id")
        .range(a, b),
    ),
    allPages((a, b) =>
      db
        .from("exercise_contexts")
        .select("session_id,exercise_id,place,station,variation")
        .eq("user_id", user.id)
        .order("session_id")
        .order("exercise_id")
        .range(a, b),
    ),
  ]);
  const rows = (
    raw as unknown as (Attempt & { session: { performed_at: string; user_id: string } })[]
  )
    .filter((s) => s.session?.user_id === user.id)
    .map(({ session, ...s }) => ({
      ...s,
      exercise_name: s.exercise_name || s.exercise_id,
      date: session.performed_at,
    }))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <Compare
          rows={rows}
          initial={contexts}
          selected={params.exercise}
          en={lang === "en"}
          unit={unit}
          account={user.id}
        />
      </main>
    </>
  );
}

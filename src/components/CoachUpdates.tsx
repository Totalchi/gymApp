import { createClient } from "@/lib/supabase/server";
import { AssignmentChanges } from "./AssignmentChanges";
import type { WeightUnit } from "@/lib/units";
import Link from "next/link";
export async function CoachUpdates({
  user,
  routine,
  en,
  unit,
  coach,
}: {
  user: string;
  routine?: string;
  en: boolean;
  unit: WeightUnit;
  coach?: boolean;
}) {
  const db = await createClient();
  let changes = db
    .from("coach_changes")
    .select("*")
    .eq("client_id", user)
    .order("changed_at", { ascending: false })
    .order("id")
    .limit(40);
  if (routine) changes = changes.eq("routine_id", routine);
  else changes = changes.eq("seen", false);
  const { data } = await changes;
  let pending = 0;
  if (!routine) {
    const { data: active } = await db
      .from("coach_clients")
      .select("id")
      .eq("client_id", user)
      .eq("status", "active");
    if (active?.length) {
      const { count } = await db
        .from("coach_feedback")
        .select("id", { count: "exact", head: true })
        .eq("seen", false)
        .in(
          "relation_id",
          active.map((c) => c.id),
        );
      pending = count ?? 0;
    }
  }
  return (
    <>
      {pending > 0 && (
        <Link className="block card-flat text-primary font-semibold mb-4 p-4" href="/coach">
          {en ? "New coach feedback" : "Nieuwe feedback van je coach"} · {pending} →
        </Link>
      )}
      <AssignmentChanges data={data ?? []} en={en} unit={unit} coach={coach} />
    </>
  );
}

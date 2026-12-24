import { createClient } from "@/lib/supabase/server";
import { gymDay, shiftDay } from "@/lib/training";
import { allPages } from "@/lib/pages";
import type { CalendarPlan, Exceptions, Visit } from "@/lib/calendar";
import { redirect } from "next/navigation";

export async function schedule() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const today = gymDay(new Date());
  const [{ data: routines }, { data: saved }, history, { data: running }] = await Promise.all([
    db
      .from("routines")
      .select("id,name,created_at,rotate_days,routine_days(id,name,weekday,day_type)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .throwOnError(),
    db.from("routine_calendar").select("*").throwOnError(),
    allPages((from, to) =>
      db
        .from("workout_sessions")
        .select("id,day_id,day_name,performed_at")
        .eq("user_id", user.id)
        .not("completed_at", "is", null)
        .gte("performed_at", shiftDay(today, -17))
        .order("performed_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    db
      .from("workout_sessions")
      .select("id,day_id,day_name,performed_at")
      .eq("user_id", user.id)
      .is("completed_at", null)
      .throwOnError(),
  ]);
  const plans: CalendarPlan[] = routines
    .filter((r) => !r.rotate_days)
    .map((r) => ({ ...r, created_at: r.created_at ? gymDay(r.created_at) : undefined }));
  const visits: Visit[] = [
    ...history.map((s) => ({ ...s, active: false })),
    ...running.map((s) => ({ ...s, active: true })),
  ].map((s) => ({
    id: s.id,
    day_id: s.day_id,
    day_name: s.day_name,
    date: gymDay(s.performed_at),
    active: s.active,
  }));
  return { db, user, today, plans, visits, saved: saved as Exceptions[] };
}

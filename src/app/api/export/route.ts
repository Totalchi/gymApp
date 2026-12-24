import { loadVolume, type Measurement } from "@/lib/measurement";
import { displayKg } from "@/lib/units";
import { gymDay } from "@/lib/training";
import { allPages } from "@/lib/pages";
import { createClient } from "@/lib/supabase/server";

/** Exporteer alle gelogde sets als CSV. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const data = await allPages((from, to) =>
    supabase
      .from("workout_sets")
      .select(
        "session_id, position,unilateral,exercise_id,exercise_name, set_number, set_type, reps, weight, one_rep_max, rir,input_unit,measurement,left_reps,right_reps,elapsed_s,distance_m,session:workout_sessions!inner(performed_at, day_name,duration_seconds)",
      )
      .eq("session.user_id", user.id)
      .eq("completed", true)
      .not("session.completed_at", "is", null)
      .order("id")
      .range(from, to),
  );

  type Row = Measurement & {
    session_id: string;
    position: number;
    unilateral: boolean;
    exercise_id: string;
    exercise_name: string | null;
    set_number: number;
    set_type: string;
    reps: number | null;
    weight: number | null;
    input_unit?: "kg" | "lb" | null;
    one_rep_max: number | null;
    rir: number | null;
    session: {
      duration_seconds: number | null;
      performed_at: string;
      day_name: string | null;
    } | null;
  };

  const rows = ((data ?? []) as unknown as Row[])
    .filter((r) => r.session)
    .sort(
      (a, b) =>
        (a.session!.performed_at ?? "").localeCompare(b.session!.performed_at ?? "") ||
        a.session_id.localeCompare(b.session_id) ||
        a.position - b.position ||
        (a.set_number ?? 0) - (b.set_number ?? 0),
    );

  const header = [
    "datum",
    "dag",
    "oefening",
    "set",
    "type",
    "reps",
    "gewicht",
    "1rm",
    "rir",
    "training_id",
    "tijdstip",
    "duur_seconden",
    "oefening_id",
    "positie",
    "eenzijdig",
    "opslageenheid",
    "invoereenheid",
    "ingevoerd_gewicht",
    "meetwijze",
    "tijd_seconden",
    "afstand_m",
    "links_reps",
    "rechts_reps",
    "volume_kg",
  ];
  const esc = (v: unknown) => {
    const raw = v == null ? "" : String(v);
    const s = typeof v === "string" && /^[=+@\-\t\r]/.test(raw) ? "'" + raw : raw;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        gymDay(r.session!.performed_at),
        r.session!.day_name ?? "",
        r.exercise_name ?? "",
        r.set_number,
        r.set_type,
        r.reps ?? "",
        r.weight ?? "",
        r.one_rep_max ?? "",
        r.rir ?? "",
        r.session_id,
        r.session!.performed_at,
        r.session!.duration_seconds ?? "",
        r.exercise_id,
        r.position,
        Number(r.unilateral),
        "kg",
        r.input_unit ?? "",
        r.input_unit && r.weight != null ? displayKg(r.weight, r.input_unit, 6) : "",
        r.measurement ?? "standard",
        r.elapsed_s ?? "",
        r.distance_m ?? "",
        r.left_reps ?? "",
        r.right_reps ?? "",
        Number(loadVolume(r).toFixed(6)),
      ]
        .map(esc)
        .join(","),
    );
  }

  return new Response(lines.join("\n"), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gymapp-workouts.csv"`,
    },
  });
}

"use client";
import { displayKg } from "@/lib/units";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { gymZone } from "@/lib/training";
import { useUnit } from "./UnitProvider";
import { useLang } from "./LangProvider";

type Logged = {
  id: string;
  performed_at: string;
  notes: string | null;
  workout_sets: {
    weight: number | null;
    reps: number | null;
    set_number: number;
    position: number;
  }[];
};
export function LiftHistory({
  exerciseId,
  before,
  owner,
}: {
  exerciseId: string;
  before: string;
  owner: string;
}) {
  const en = useLang() === "en",
    unit = useUnit();
  const [list, setList] = useState<Logged[]>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function load() {
    if (busy || list) return;
    setBusy(true);
    setFailed(false);
    try {
      if (!navigator.onLine) throw Error();
      const { data } = await createClient()
        .from("workout_sessions")
        .select("id,performed_at,notes,workout_sets!inner(weight,reps,set_number,position)")
        .eq("user_id", owner)
        .lt("performed_at", before)
        .not("completed_at", "is", null)
        .eq("workout_sets.exercise_id", exerciseId)
        .eq("workout_sets.completed", true)
        .neq("workout_sets.set_type", "warmup")
        .order("performed_at", { ascending: false })
        .order("id")
        .limit(3)
        .throwOnError();
      setList(data ?? []);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary">
        {en ? "Compare last 3 workouts" : "Vergelijk de laatste 3 trainingen"}
      </summary>
      {busy && <p role="status">…</p>}
      {failed && (
        <button
          type="button"
          className="min-h-11 text-left text-warning"
          onClick={() => void load()}
        >
          {en
            ? "Connect to load history. Retry"
            : "Verbind met internet voor je historiek. Opnieuw proberen"}
        </button>
      )}
      {list?.length === 0 && (
        <p>{en ? "No previous working sets yet." : "Nog geen eerdere werksets."}</p>
      )}
      {list?.map((s) => (
        <div key={s.id} className="border-t border-line py-2">
          <b>
            {new Date(s.performed_at).toLocaleDateString(en ? "en-GB" : "nl-BE", {
              timeZone: gymZone,
              dateStyle: "medium",
            })}
          </b>
          <p>
            {s.workout_sets
              .slice()
              .sort((a, b) => a.position - b.position || a.set_number - b.set_number)
              .map(
                (r) =>
                  (r.weight != null ? displayKg(r.weight, unit) + " " + unit + " × " : "") +
                  (r.reps ?? "–"),
              )
              .join("  /  ")}
          </p>
          {s.notes && <p className="mt-1 whitespace-pre-wrap break-words text-muted">{s.notes}</p>}
        </div>
      ))}
    </details>
  );
}

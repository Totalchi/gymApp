import { isStandard, type Measurement } from "@/lib/measurement";
import { allPages } from "@/lib/pages";
import { estimateOneRepMax } from "./rir";
import type { createClient } from "./supabase/server";
export async function recordPRs(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: { id: string },
  sessionId: string,
  sets: (Measurement & {
    exercise_id: string;
    exercise_name: string | null;
    set_type: string;
    weight: number | null;
    reps: number | null;
    rir: number | null;
  })[],
) {
  // PR-detectie: een nieuw geschat 1RM-record op een oefening → 🏆 melding.
  try {
    const sessionBest: Record<string, number> = {};
    const nameById: Record<string, string | null> = {};
    for (const s of sets) {
      if (!isStandard(s) || s.set_type === "warmup") continue;
      const e = estimateOneRepMax(s.weight ?? 0, s.reps ?? 0, s.rir ?? 0);
      if (e > (sessionBest[s.exercise_id] ?? 0)) sessionBest[s.exercise_id] = e;
      nameById[s.exercise_id] = s.exercise_name;
    }
    const exIds = Object.keys(sessionBest);
    if (exIds.length) {
      const prevSets = await allPages((from, to) =>
        supabase
          .from("workout_sets")
          .select(
            "exercise_id, weight, reps, rir, set_type, session:workout_sessions!inner(user_id,completed_at)",
          )
          .in("exercise_id", exIds)
          .eq("session.user_id", user.id)
          .eq("measurement", "standard")
          .eq("completed", true)
          .not("session.completed_at", "is", null)
          .neq("session_id", sessionId)
          .order("id")
          .range(from, to),
      );
      type PR = {
        rir: number | null;
        exercise_id: string;
        weight: number | null;
        reps: number | null;
        set_type: string | null;
        session: { user_id: string } | null;
      };
      const prevBest: Record<string, number> = {};
      for (const r of (prevSets ?? []) as unknown as PR[]) {
        if (!r.session || r.session.user_id !== user.id) continue;
        if (r.set_type === "warmup") continue;
        const e = estimateOneRepMax(r.weight ?? 0, r.reps ?? 0, r.rir ?? 0);
        if (e > (prevBest[r.exercise_id] ?? 0)) prevBest[r.exercise_id] = e;
      }
      const prNotifs = exIds
        .filter(
          (id) =>
            sessionBest[id] > 0 && (prevBest[id] ?? 0) > 0 && sessionBest[id] > prevBest[id] + 0.01,
        )
        .map((id) => ({
          user_id: user.id,
          actor_id: user.id,
          type: "pr",
          data: {
            exercise: nameById[id] ?? "oefening",
            e1rm: String(Math.round(sessionBest[id])),
            exerciseId: id,
          },
        }));
      if (prNotifs.length) {
        await supabase.from("notifications").insert(prNotifs);
        // Bewaar het aantal PR's op de sessie zodat de feed snel een 🏆-badge
        // kan tonen zonder per workout opnieuw te rekenen.
        await supabase
          .from("workout_sessions")
          .update({ pr_count: prNotifs.length })
          .eq("id", sessionId);
      }
    }
  } catch {}
}

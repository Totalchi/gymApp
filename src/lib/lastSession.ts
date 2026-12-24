import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * De sets van je meest recente afgeronde training per oefening. Eén kleine
 * vraag per oefening (tegelijk), zodat dit even snel blijft als je historie groeit.
 */
export async function lastSessionSets<T extends { exercise_id: string; set_number: number }>(
  db: Db,
  userId: string,
  exerciseIds: string[],
  columns: string,
  { before, standard }: { before?: { id: string; performed_at: string }; standard?: boolean } = {},
): Promise<Record<string, T[]>> {
  const found = await Promise.all(
    exerciseIds.map(async (exerciseId) => {
      let query = db
        .from("workout_sessions")
        .select("id,performed_at,workout_sets!inner(" + columns + ")")
        // Expliciet: RLS laat ook gedeelde trainingen van gevolgden door.
        .eq("user_id", userId)
        .not("completed_at", "is", null)
        .eq("workout_sets.exercise_id", exerciseId)
        .eq("workout_sets.completed", true);
      if (standard) query = query.eq("workout_sets.measurement", "standard");
      if (before) query = query.neq("id", before.id).lt("performed_at", before.performed_at);
      const { data } = await query
        .order("performed_at", { ascending: false })
        .order("id")
        .limit(1)
        .throwOnError();
      const session = (data as unknown as { workout_sets: T[] }[] | null)?.[0];
      const sets = [...(session?.workout_sets ?? [])].sort((a, b) => a.set_number - b.set_number);
      return [exerciseId, sets] as const;
    }),
  );
  return Object.fromEntries(found);
}

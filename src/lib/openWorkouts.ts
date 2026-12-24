export type OpenWorkout = {
  id: string;
  day_id: string | null;
  day_name: string | null;
  performed_at: string;
  workout_sets: { completed: boolean }[];
};

/**
 * Een tweede tik op dezelfde startknop mag geen tweede training maken: dan openen
 * we gewoon de training die net begonnen is.
 */
export function justStarted(
  open: OpenWorkout[],
  dayId: string | null,
  dayName: string | null,
  now = Date.now(),
) {
  return open.find(
    (s) =>
      now - Date.parse(s.performed_at) < 60_000 &&
      s.day_id === dayId &&
      (dayId !== null || s.day_name === dayName) &&
      !s.workout_sets.some((w) => w.completed),
  );
}

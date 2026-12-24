import { gymDay, trainingWeek } from "./training";
export function nextDay<T extends { id: string; day_type: string; day_order: number }>(
  days: T[],
  recent: { day_id: string | null }[],
) {
  const choices = days
    .filter((d) => d.day_type !== "rest")
    .sort((a, b) => a.day_order - b.day_order || a.id.localeCompare(b.id));
  if (!choices.length) return null;
  const latest = recent.find((s) => choices.some((d) => d.id === s.day_id));
  return choices[(choices.findIndex((d) => d.id === latest?.day_id) + 1) % choices.length];
}
export type TargetRow = {
  exercise_id: string;
  set_type: string;
  weight: number | null;
  reps: number | null;
  session_id: string;
  session: { performed_at: string };
};
export function weeklyCount(rows: TargetRow[], today: string) {
  const dates = new Set(trainingWeek(today));
  return new Set(
    rows
      .filter(
        (r) =>
          r.session &&
          dates.has(gymDay(r.session.performed_at)) &&
          gymDay(r.session.performed_at) <= today,
      )
      .map((s) => s.session_id),
  ).size;
}
export function achieved<T extends Pick<TargetRow, "exercise_id" | "set_type" | "weight" | "reps">>(
  rows: T[],
  id: string,
  minReps?: number | null,
) {
  return rows.reduce((best, row) => {
    if (
      id !== row.exercise_id ||
      row.set_type === "warmup" ||
      !row.reps ||
      row.reps < (minReps ?? 1)
    )
      return best;
    return Math.max(best, minReps ? (row.weight ?? 0) : row.reps);
  }, 0);
}

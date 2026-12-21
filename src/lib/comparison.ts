import { type Measured, repCount } from "./measurement";
export type Attempt = Measured & {
  session_id: string;
  exercise_id: string;
  exercise_name: string;
  date: string;
};
export type Context = {
  session_id: string;
  exercise_id: string;
  place: string;
  station: string;
  variation: string;
};
export const keyFor = (s: Pick<Attempt, "session_id" | "exercise_id">) =>
  s.session_id + "/" + s.exercise_id;
export const modeFor = (s: Measured) =>
  (s.measurement ?? "standard") + (s.unilateral ? "_side" : "");
export type Filters = Pick<Context, "place" | "station" | "variation">;
export function compareRows(
  rows: Attempt[],
  contexts: Map<string, Context>,
  first: string,
  other: string,
  mode: string,
  filters: Filters,
) {
  const groups = new Map<string, Attempt[]>();
  for (const row of rows) {
    if (
      (row.exercise_id !== first && (!other || row.exercise_id !== other)) ||
      modeFor(row) !== mode
    )
      continue;
    const key = keyFor(row),
      label = contexts.get(key);
    if (
      (Object.keys(filters) as (keyof Filters)[]).some(
        (k) => filters[k] && filters[k] !== label?.[k],
      )
    )
      continue;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) => Date.parse(b[0].date) - Date.parse(a[0].date));
}
export function metric(group: Attempt[], reps = false) {
  const mode = group[0].measurement;
  const values = group
    .map((s) =>
      reps
        ? repCount(s)
        : mode === "time"
          ? s.elapsed_s
          : mode === "distance"
            ? s.distance_m
            : s.weight,
    )
    .filter((x): x is number => x != null);
  return values.length
    ? mode === "assisted" && !reps
      ? Math.min(...values)
      : Math.max(...values)
    : null;
}

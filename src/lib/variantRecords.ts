import { labelFor, type Measured, type Mode } from "./measurement";
import { displayKg, type WeightUnit } from "./units";
type Row = Measured & { set_type: string | null; completed?: boolean };
type Performance = Row & { exercise_id: string; exercise_name?: string | null };
type Metric = {
  mode: Mode;
  value: number;
  unit: "s" | "m" | "reps" | "kg";
  at?: number;
  lower?: boolean;
};
export function metrics(s: Row): Metric[] {
  const mode = s.measurement;
  if (!mode || mode === "standard" || s.set_type === "warmup" || s.completed === false) return [];
  if (mode === "time") return s.elapsed_s ? [{ mode, value: s.elapsed_s, unit: "s" }] : [];
  if (mode === "distance") {
    if (!s.distance_m) return [];
    const result: Metric[] = [{ mode, value: s.distance_m, unit: "m" }];
    if (s.elapsed_s)
      result.push({ mode, value: s.elapsed_s, unit: "s", at: s.distance_m, lower: true });
    return result;
  }
  if (!s.reps) return [];
  if (mode === "sides") return [{ mode, value: s.reps, unit: "reps", at: s.weight ?? 0 }];
  if (!s.weight) return [];
  if (mode === "assisted") return [{ mode, value: s.weight, unit: "kg", at: s.reps, lower: true }];
  return [{ mode, value: s.weight, unit: "kg" }];
}
export const metricKey = (m: Metric) => JSON.stringify([m.mode, m.unit, m.at]);
export const better = (a: Metric, b: Metric) => (a.lower ? a.value < b.value : a.value > b.value);
export const metricNumber = (m: Metric, unit: WeightUnit) =>
  m.unit === "kg" ? displayKg(m.value, unit, 3) : m.value;
export function metricValue(m: Metric, unit: WeightUnit, en: boolean) {
  return (
    metricNumber(m, unit).toLocaleString(en ? "en-GB" : "nl-BE", { maximumFractionDigits: 3 }) +
    " " +
    (m.unit === "kg" ? unit : m.unit)
  );
}
export function metricName(m: Metric, unit: WeightUnit, en: boolean) {
  if (m.mode === "distance" && m.lower) return (en ? "Fastest " : "Snelste ") + m.at + " m";
  if (m.mode === "assisted")
    return (en ? "Least assistance" : "Minste hulp") + " · " + m.at + " reps";
  if (m.mode === "sides")
    return (
      (en ? "Left + right" : "Links + rechts") +
      " · " +
      metricValue({ ...m, unit: "kg", value: m.at ?? 0 }, unit, en)
    );
  return labelFor(m.mode, en);
}
function best(rows: Performance[]) {
  const found = new Map<
    string,
    { key: string; metric: Metric; name?: string | null; id: string }
  >();
  for (const row of rows)
    for (const metric of metrics(row)) {
      const key = JSON.stringify([row.exercise_id, metricKey(metric)]),
        old = found.get(key);
      if (!old || better(metric, old.metric))
        found.set(key, { key, metric, name: row.exercise_name, id: row.exercise_id });
    }
  return found;
}
export function variantBests(rows: Performance[], history: Performance[]) {
  const prev = best(history);
  return [...best(rows).values()].flatMap((current) => {
    const old = prev.get(current.key);
    return old && better(current.metric, old.metric) ? [{ ...current, previous: old.metric }] : [];
  });
}

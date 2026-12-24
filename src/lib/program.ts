import { trainingWeek } from "./training";
import { isStandard, type Measurement } from "./measurement";
export type Adjustment = { sets?: number; weight?: number };
export type Week = Record<string, Adjustment & { exercise_id: string }>;
export type Program = { start_day: string; weeks: Week[]; revision: string };
export type Base = {
  id: string;
  exercise_id: string;
  sets: number;
  weight: number | null;
  reps: number | null;
  reps_max: number | null;
  use_target_weight?: boolean;
  unilateral: boolean;
};
export type Target = Base & {
  name: string;
  original: Pick<Base, "sets" | "weight" | "reps" | "reps_max">;
};
export type Snapshot = { week: number | null; entries: Target[] };
export function weekIndex(program: Program | null | undefined, day: string) {
  if (!program || !Array.isArray(program.weeks)) return -1;
  const index = Math.floor((Date.parse(day) - Date.parse(program.start_day)) / 604800000);
  return index >= 0 && index < program.weeks.length ? index : -1;
}
export function resolveWeek<T extends Base>(
  item: T,
  program: Program | null | undefined,
  day: string,
): T {
  const change = program?.weeks?.[weekIndex(program, day)]?.[item.id];
  if (!change || change.exercise_id !== item.exercise_id) return item;
  return {
    ...item,
    sets: change.sets ?? item.sets,
    weight: change.weight ?? item.weight,
    use_target_weight: change.weight != null || item.use_target_weight,
  };
}
export function snapshot(
  items: (Base & { name: string })[],
  program: Program | null | undefined,
  day: string,
): Snapshot {
  const week = weekIndex(program, day);
  return {
    week: week < 0 ? null : week + 1,
    entries: items.map(
      ({ id, exercise_id, sets, weight, reps, reps_max, name, unilateral, use_target_weight }) => {
        const original = { sets, weight, reps, reps_max };
        return {
          ...resolveWeek(
            { ...original, id, exercise_id, unilateral, use_target_weight },
            program,
            day,
          ),
          name,
          original,
        };
      },
    ),
  };
}
export function validProgram(start: string, weeks: Week[]) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(start) ||
    !Number.isFinite(Date.parse(start)) ||
    trainingWeek(start)[0] !== start ||
    !Array.isArray(weeks) ||
    weeks.length < 1 ||
    weeks.length > 12
  )
    return false;
  return weeks.every(
    (w) =>
      !!w &&
      typeof w === "object" &&
      !Array.isArray(w) &&
      Object.entries(w).every(
        ([key, v]) =>
          !!v &&
          typeof v === "object" &&
          !!key &&
          typeof v.exercise_id === "string" &&
          Object.keys(v).every((k) => ["exercise_id", "sets", "weight"].includes(k)) &&
          (v.sets === undefined || (Number.isInteger(v.sets) && v.sets > 0 && v.sets <= 50)) &&
          (v.weight === undefined ||
            (Number.isFinite(v.weight) && v.weight >= 0 && v.weight <= 5000)),
      ),
  );
}
export type Performed = Measurement & {
  exercise_id: string;
  exercise_name?: string | null;
  set_type: string | null;
  reps: number | null;
  weight: number | null;
  unilateral: boolean | null;
};
export type Delta = {
  id: string;
  name: string;
  field: "sets" | "reps" | "weight";
  goal: number | null;
  high?: number | null;
  actual: number;
  original: number | null;
  canApply: boolean;
};
export function compareTargets(plan: Snapshot, rows: Performed[]) {
  const work = rows.filter((s) => s.set_type !== "warmup");
  const changes: Delta[] = [];
  const other: string[] = [];
  const mixed: {
    id: string;
    name: string;
    rows: { weight: number | null; reps: number | null }[];
  }[] = [];
  for (const item of plan.entries) {
    const sets = work.filter((s) => s.exercise_id === item.exercise_id);
    if (
      plan.entries.filter((e) => e.exercise_id === item.exercise_id).length !== 1 ||
      sets.some((s) => !isStandard(s) || !!s.unilateral !== !!item.unilateral)
    ) {
      other.push(item.name);
      continue;
    }
    function add(field: Delta["field"], actual: number, valid: boolean) {
      const goal = item[field],
        high = field === "reps" ? item.reps_max : null;
      if (goal != null && actual >= goal && actual <= (high ?? goal)) return;
      const original = item.original[field];
      changes.push({
        id: item.id,
        name: item.name,
        field,
        goal,
        high,
        actual,
        original,
        canApply: valid && actual !== original,
      });
    }
    add("sets", sets.length, sets.length > 0 && sets.length <= 50);
    const first = sets[0];
    if (!first) continue;
    if (sets.some((s) => s.reps !== first.reps || s.weight !== first.weight))
      mixed.push({
        id: item.id,
        name: item.name,
        rows: sets.map(({ weight, reps }) => ({ weight, reps })),
      });
    if (
      first.weight == null &&
      item.weight != null &&
      item.weight > 0 &&
      sets.every((s) => s.weight == null)
    )
      add("weight", 0, false);
    if (first.reps && sets.every((s) => s.reps === first.reps))
      add("reps", first.reps, first.reps <= 999);
    if (first.weight != null && first.weight > 0 && sets.every((s) => s.weight === first.weight))
      add("weight", first.weight, first.weight <= 5000);
  }
  const extras = [
    ...new Set(
      work
        .filter((r) => !plan.entries.some((e) => e.exercise_id === r.exercise_id))
        .map((s) => s.exercise_name || s.exercise_id),
    ),
  ];
  return { changes, mixed, extras, other: [...new Set(other)] };
}

export function validSnapshot(s?: Snapshot): s is Snapshot {
  if (
    !s ||
    !Array.isArray(s.entries) ||
    s.entries.length > 500 ||
    !(s.week === null || (Number.isInteger(s.week) && s.week >= 1 && s.week <= 12))
  )
    return false;
  const numbers = (b: Target["original"]) =>
    !!b &&
    Number.isInteger(b.sets) &&
    [b.reps, b.reps_max, b.weight].every((n) => n == null || Number.isFinite(n));
  return s.entries.every(
    (e) =>
      !!e &&
      typeof e.id === "string" &&
      typeof e.name === "string" &&
      e.name.length <= 500 &&
      typeof e.exercise_id === "string" &&
      typeof e.unilateral === "boolean" &&
      numbers(e) &&
      numbers(e.original),
  );
}

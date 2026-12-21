import { snapshot, type Snapshot, type Program } from "./program";
import { gymDay } from "./training";
import { fromKg, toKg } from "./units";
import { measureFields, isStandard, timed, type Measurement } from "./measurement";
import type { Exercise, SetType } from "./types";
import type { LoggerInitialGroup } from "../components/WorkoutLogger";
import { validPerformedSet } from "./training";
import { SET_TYPES } from "./types";
import { parseRestToSeconds } from "./rest";

export type Previous = Measurement & {
  kg?: number | null;
  weight: number | null;
  reps: number | null;
};
export type Plan = {
  program?: Program | null;
  id: string;
  routineId: string;
  routine: string;
  name: string;
  weekday: number | null;
  entries: {
    id?: string;
    use_target_weight?: boolean;
    exercise_id: string;
    position: number;
    sets: number;
    kg?: number | null;
    maxKg?: number | null;
    warmup_sets: number;
    reps: number | null;
    reps_max: number | null;
    rest: string | null;
    weight: number | null;
    one_rep_max: number | null;
    rir: number | null;
    superset_group: number | null;
    notes?: string;
    unilateral: boolean;
  }[];
};
export type PlanPhoto = { id: string; url: string; bytes: number };
export type Kit = {
  photos?: PlanPhoto[];
  owner: string;
  exercises: Exercise[];
  favorites: string[];
  plans: Plan[];
  previous: Record<string, Previous[]>;
  updated: number;
  lang: "nl" | "en";
  unit: "kg" | "lb";
};
export type Session = {
  targets?: Snapshot;
  owner: string;
  sessionId: string;
  dayName: string;
  performedAt: string;
  dayId?: string;
  routineId?: string;
  local: boolean;
};
export type Opening = Session & {
  unit?: "kg" | "lb";
  initialGroups: LoggerInitialGroup[];
  initialNotes: string;
};
export type Job = Session & {
  receipt: string;
  finished: string;
  seconds: number;
  notes: string;
  sets: (Measurement & {
    exercise_id: string;
    exercise_name: string;
    input_unit?: "kg" | "lb" | null;
    set_number: number;
    weight: number | null;
    reps: number | null;
    rir: number | null;
    one_rep_max: number | null;
    set_type: SetType;
    position: number;
    unilateral: boolean;
    completed: boolean;
  })[];
};
export function validJob(job: Job) {
  return (
    !!job &&
    typeof job.local === "boolean" &&
    typeof job.dayName === "string" &&
    typeof job.notes === "string" &&
    typeof job.sessionId === "string" &&
    typeof job.receipt === "string" &&
    Number.isFinite(Date.parse(job.performedAt)) &&
    Number.isFinite(Date.parse(job.finished)) &&
    Number.isSafeInteger(job.seconds) &&
    job.seconds >= 0 &&
    job.seconds <= 2147483647 &&
    Array.isArray(job.sets) &&
    job.sets.length > 0 &&
    job.sets.every(
      (s) =>
        s &&
        s.completed === true &&
        (!timed(s) || s.one_rep_max == null) &&
        (s.input_unit == null || s.input_unit === "lb" || s.input_unit === "kg") &&
        (s.one_rep_max == null || (Number.isFinite(s.one_rep_max) && s.one_rep_max >= 0)) &&
        typeof s.exercise_id === "string" &&
        !!s.exercise_id &&
        typeof s.exercise_name === "string" &&
        Number.isInteger(s.set_number) &&
        s.set_number > 0 &&
        Number.isInteger(s.position) &&
        s.position >= 0 &&
        SET_TYPES.includes(s.set_type) &&
        typeof s.unilateral === "boolean" &&
        validPerformedSet(s),
    )
  );
}
export function planSnapshot(kit: Kit, plan: Plan, date: string) {
  return snapshot(
    plan.entries.map((p, i) => ({
      ...p,
      name: kit.exercises.find((e) => e.id === p.exercise_id)?.name ?? p.exercise_id,
      id: p.id ?? "legacy-" + i,
      weight: p.kg ?? toKg(p.weight, kit.unit),
    })),
    plan.program,
    gymDay(date),
  );
}
export function planGroups(
  kit: Kit,
  plan: Plan,
  targets = planSnapshot(kit, plan, new Date().toISOString()),
): LoggerInitialGroup[] {
  return plan.entries.map((base, index) => {
    const target = targets.entries[index];
    const p = {
      ...base,
      sets: target.sets,
      weight: fromKg(target.weight, kit.unit),
      kg: target.weight,
    };
    const fixed = !!target.use_target_weight;
    const ex = kit.exercises.find((e) => e.id === p.exercise_id);
    const previous = Object.hasOwn(kit.previous, p.exercise_id) ? kit.previous[p.exercise_id] : [];
    const first = fixed ? p.weight : (previous[0]?.weight ?? p.weight);
    const warmups = !previous.length || isStandard(previous[0]) ? (p.warmup_sets ?? 0) : 0;
    return {
      exerciseId: p.exercise_id,
      planned: p.sets,
      name: ex?.name ?? p.exercise_id,
      image: null,
      restSeconds: parseRestToSeconds(p.rest),
      superset: p.superset_group || null,
      previous: previous.filter(isStandard),
      unilateral: p.unilateral,
      targetRir: p.rir,
      instruction: p.notes ?? undefined,
      repTarget: p.reps
        ? String(p.reps) + (p.reps_max && p.reps_max !== p.reps ? "-" + p.reps_max : "")
        : null,
      sets: Array.from({ length: Math.max(1, p.sets ?? 1) + warmups }, (_, i) => {
        const warm = i < warmups,
          prev =
            previous[i - warmups] ??
            (previous[0] && !isStandard(previous[0]) ? previous[0] : undefined);
        const measured = !!prev && !isStandard(prev);
        return {
          ...measureFields(warm ? undefined : (prev ?? previous[0])),
          setType: warm ? "warmup" : "normal",
          completed: false,
          kg: warm ? undefined : fixed && !measured ? p.kg : (prev?.kg ?? (measured ? null : p.kg)),
          maxKg: measured ? null : p.maxKg,
          weight: warm
            ? first
              ? Math.round(first) / 2
              : null
            : fixed && !measured
              ? p.weight
              : (prev?.weight ?? (measured ? null : p.weight)),
          reps: warm ? null : (prev?.reps ?? null),
          oneRm: warm || measured ? null : p.one_rep_max,
          rir: null,
        };
      }),
    };
  });
}

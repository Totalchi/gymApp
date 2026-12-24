import { timed, type Measurement } from "./measurement";
import { gymDay, volumeOf } from "./training";
import { MUSCLE_GROUPS } from "./types";
export type Muscle = (typeof MUSCLE_GROUPS)[number];
export type WorkRow = Measurement & {
  exercise_id: string;
  exercise_name: string | null;
  exercise: { name: string; primary_muscles: string[] | null } | null;
  session: {
    id: string;
    user_id: string;
    completed_at: string | null;
    performed_at: string;
  } | null;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  unilateral: boolean;
  completed: boolean;
  set_type: string | null;
};
export type Result = {
  date: string;
  weight: number;
  reps: number;
  sets: number;
  topSets: number;
  totalReps: number;
};
export type Lift = { id: string; name: string; history: Result[] };
export type Region = {
  muscle: Muscle;
  count: number;
  volume: number;
  days: number;
  last: string | null;
  lifts: { id: string; name: string; count: number }[];
};

export function filterWork(rows: WorkRow[], userId: string, since: string | null, today: string) {
  return rows.filter((s) => {
    if (
      !s.session?.completed_at ||
      s.session.user_id !== userId ||
      !s.completed ||
      s.set_type === "warmup" ||
      (!timed(s) && (!s.reps || s.reps < 1)) ||
      (s.weight ?? 0) < 0
    )
      return false;
    const day = gymDay(s.session.performed_at);
    return (!since || day >= since) && day <= today;
  });
}

// Each workout contributes a single observation per exercise. Count sets
// once per primary muscle, and never multiply the session totals by muscles.
export function summarize(rows: WorkRow[]) {
  const muscles = new Map(
    MUSCLE_GROUPS.map((m) => [
      m,
      { days: new Set<string>(), count: 0, volume: 0, byId: new Map<string, number>() },
    ]),
  );
  const exercises = new Map<string, { name: string; logs: Map<string, Result> }>();
  for (const s of rows) {
    if (!s.session || !s.reps) continue;
    const { performed_at: date, id: sessionId } = s.session;
    const id = s.exercise_id;
    const weight = s.weight ?? 0;
    const day = gymDay(date);
    const ex = exercises.get(id) ?? {
      name: s.exercise?.name || s.exercise_name || id,
      logs: new Map<string, Result>(),
    };
    const log = ex.logs.get(sessionId) ?? {
      date,
      weight,
      reps: s.reps,
      sets: 0,
      topSets: 0,
      totalReps: 0,
    };
    log.sets++;
    log.totalReps += s.reps;
    if (weight > log.weight) {
      log.weight = weight;
      log.reps = s.reps;
      log.topSets = 1;
    } else if (weight === log.weight) {
      log.topSets++;
      log.reps = Math.max(log.reps, s.reps);
    }
    ex.logs.set(sessionId, log);
    exercises.set(id, ex);
    for (const key of new Set(s.exercise?.primary_muscles ?? [])) {
      const region = muscles.get(key as Muscle);
      if (!region) continue;
      region.count++;
      region.volume += volumeOf([s]);
      region.days.add(day);
      region.byId.set(id, (region.byId.get(id) ?? 0) + 1);
    }
  }
  const regions: Region[] = Array.from(muscles, ([muscle, v]) => ({
    muscle,
    count: v.count,
    volume: v.volume,
    days: v.days.size,
    last: [...v.days].sort().at(-1) ?? null,
    lifts: Array.from(v.byId, ([id, count]) => ({ id, count, name: exercises.get(id)!.name })).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    ),
  })).sort((a, b) => b.count - a.count);
  const lifts: Lift[] = Array.from(exercises, ([id, ex]) => ({
    id,
    name: ex.name,
    history: [...ex.logs.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
  })).sort(
    (a, b) =>
      Date.parse(b.history[0].date) - Date.parse(a.history[0].date) ||
      b.history.length - a.history.length ||
      a.name.localeCompare(b.name),
  );
  return { regions, lifts };
}

export function pattern(history: Result[]) {
  const [now, prev, older] = history;
  if (!prev) return "first";
  if (Boolean(now.weight) !== Boolean(prev.weight)) return "different";
  if (now.weight === prev.weight && now.reps === prev.reps) {
    if (older && prev.weight === older.weight && prev.reps === older.reps) return "steady";
    return "same";
  }
  if (now.weight === prev.weight) return now.reps > prev.reps ? "more" : "fewer";
  if (now.weight > prev.weight && now.reps >= prev.reps) return "heavier";
  return "different";
}

// Local k-nearest-neighbours regression, excluding the current observation.
// Inputs: relative top load and number of sets at that load. Target: best
// reps at that load. Only compare recent, similar sessions of this lift.
export function reference(history: Result[]) {
  const [now, ...past] = history;
  if (!now?.weight) return null;
  const matches = past
    .map((row) => ({
      row,
      change: Math.abs(row.weight - now.weight) / now.weight,
      diff: Math.abs(row.topSets - now.topSets),
    }))
    .filter(
      (p) =>
        p.change <= 0.05 &&
        p.diff <= 1 &&
        Date.parse(now.date) - Date.parse(p.row.date) <= 90 * 86400000,
    )
    .map((p) => ({ ...p, distance: Math.hypot(p.change / 0.05, p.diff) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5);
  if (matches.length < 3) return null;
  const reps = matches.map((p) => p.row.reps);
  return {
    typical: Math.round((reps.reduce((a, b) => a + b) / matches.length) * 10) / 10,
    samples: matches.map((p) => p.row),
  };
}

export const RANGES: { key: string; days: number | null }[] = [
  { key: "7d", days: 7 },
  { key: "30d", days: 30 },
  { key: "3m", days: 90 },
  { key: "1y", days: 365 },
  { key: "all", days: null },
];

import { isStandard, type Measurement } from "./measurement";
import { estimateOneRepMax } from "./rir";
type Performed = Measurement & {
  exercise_id: string;
  exercise_name?: string | null;
  weight: number | null;
  reps: number | null;
  rir: number | null;
  set_type: string | null;
  unilateral: boolean | null;
  session_id?: string;
};
type Metric = {
  weight: number;
  e1rm: number;
  volume: number;
  reps: Map<number, number>;
  id: string;
  name: string;
  unilateral: boolean;
};
export type PersonalBest = {
  id: string;
  name: string;
  unilateral: boolean;
  kind: "weight" | "e1rm" | "volume" | "reps";
  at?: number;
  current: number;
  previous: number;
};
function measure(sets: Performed[]) {
  const groups = new Map<string, Metric>();
  const volume = new Map<string, Map<string, number>>();
  for (const s of sets) {
    if (!isStandard(s) || s.set_type === "warmup" || !s.reps || s.reps < 1) continue;
    const key = JSON.stringify([s.exercise_id, !!s.unilateral]),
      w = s.weight ?? 0;
    const m = groups.get(key) ?? {
      id: s.exercise_id,
      name: s.exercise_name || s.exercise_id,
      unilateral: !!s.unilateral,
      weight: 0,
      e1rm: 0,
      volume: 0,
      reps: new Map<number, number>(),
    };
    m.weight = Math.max(m.weight, w);
    m.e1rm = Math.max(m.e1rm, estimateOneRepMax(w, s.reps, s.rir ?? 0));
    const load = Math.round(w * 1000000) / 1000000;
    m.reps.set(load, Math.max(m.reps.get(load) ?? 0, s.reps));
    const sessions = volume.get(key) ?? new Map<string, number>();
    const session = s.session_id ?? "current";
    const v = (sessions.get(session) ?? 0) + w * s.reps * (s.unilateral ? 2 : 1);
    sessions.set(session, v);
    m.volume = Math.max(m.volume, v);
    volume.set(key, sessions);
    groups.set(key, m);
  }
  return groups;
}
export function personalBests(rows: Performed[], past: Performed[]) {
  const current = measure(rows),
    previous = measure(past);
  const records: PersonalBest[] = [];
  const first: string[] = [];
  for (const [key, m] of current) {
    const prev = previous.get(key);
    if (!prev) {
      first.push(m.name);
      continue;
    }
    const { id, name, unilateral } = m;
    for (const kind of ["weight", "volume", "e1rm"] as const) {
      const value = m[kind],
        old = prev[kind];
      if (old > 0 && value > old + (kind === "e1rm" ? 0.01 : 1e-7))
        records.push({ id, name, unilateral, kind, current: value, previous: old });
    }
    for (const [at, n] of m.reps) {
      const old = prev.reps.get(at);
      if (old && n > old)
        records.push({ id, name, unilateral, kind: "reps", at, current: n, previous: old });
    }
  }
  return { first, records };
}

import {
  timed,
  repCount,
  loadVolume,
  effectiveLoad,
  isStandard,
  type Measurement,
} from "./measurement";
import { gymDay, shiftDay } from "./training";
export type WeekSet = Measurement & {
  session: { id: string; day_name: string; performed_at: string };
  reps: number | null;
  weight: number | null;
  set_type: string | null;
  unilateral: boolean;
  completed: boolean;
  exercise_id: string;
  exercise_name: string | null;
};
export function period(rows: WeekSet[], end: string, length: number) {
  const start = shiftDay(end, 1 - length);
  const days = new Set<string>();
  const sessions = new Map<
    string,
    { name: string; date: string; sets: number; reps: number; volume: number }
  >();
  const best = new Map<string, { name: string; id: string; weight: number; reps: number }>();
  let sets = 0,
    reps = 0,
    volume = 0,
    loaded = 0;
  for (const r of rows) {
    if (
      !r.session ||
      !r.completed ||
      (!timed(r) && (!r.reps || r.reps < 1)) ||
      r.set_type === "warmup"
    )
      continue;
    const date = gymDay(r.session.performed_at);
    if (date < start || date > end) continue;
    days.add(date);
    const count = repCount(r),
      weight = effectiveLoad(r),
      v = loadVolume(r);
    const s = sessions.get(r.session.id) ?? {
      name: r.session.day_name,
      date,
      sets: 0,
      reps: 0,
      volume: 0,
    };
    s.sets++;
    s.reps += count;
    s.volume += v;
    sessions.set(r.session.id, s);
    sets++;
    reps += count;
    volume += v;
    if (weight <= 0) continue;
    loaded += count;
    if (!isStandard(r) || !r.reps) continue;
    const key = JSON.stringify([r.exercise_id, r.unilateral, weight]);
    if ((best.get(key)?.reps ?? 0) < r.reps)
      best.set(key, {
        name: r.exercise_name ?? r.exercise_id,
        id: r.session.id,
        weight,
        reps: r.reps,
      });
  }
  return {
    start,
    end,
    days: days.size,
    sets,
    reps,
    loaded,
    volume,
    weight: loaded ? volume / loaded : null,
    sessions,
    best,
  };
}
export function compareWeeks(rows: WeekSet[], today: string, length = 7) {
  const current = period(rows, today, length);
  const prior = period(rows, shiftDay(today, -length), length);
  let gain = null as null | {
    name: string;
    weight: number;
    from: number;
    to: number;
    id: string;
    before: string;
  };
  for (const [key, row] of current.best) {
    const old = prior.best.get(key);
    if (old && row.reps > old.reps && (!gain || row.reps - old.reps > gain.to - gain.from))
      gain = {
        name: row.name,
        weight: row.weight,
        from: old.reps,
        to: row.reps,
        id: row.id,
        before: old.id,
      };
  }
  return { current, prior, gain };
}

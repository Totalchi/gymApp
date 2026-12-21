import { shiftDay, trainingWeek } from "./training";

export type PlanDay = { id: string; name: string; weekday: number | null; day_type: string };
export type CalendarPlan = {
  id: string;
  name: string;
  created_at?: string;
  rotate_days?: boolean;
  routine_days: PlanDay[];
};
export type Move = { day: string; from: string; to: string };
export type Exceptions = {
  routine_id: string;
  revision: string;
  moves: Move[];
  previous: Move[] | null;
};
export type Visit = {
  id: string;
  day_id: string | null;
  day_name: string;
  date: string;
  active: boolean;
};
export type Entry = {
  day: string;
  name: string;
  from: string;
  date: string;
  routine: string;
  plan: string;
  visit?: Visit;
};
export type ShiftRequest = {
  routine: string;
  revision: string | null;
  day: string;
  from: string;
  to: string;
  rest: boolean;
  undo: boolean;
};
export const keyFor = (m: Pick<Move, "day" | "from">) => m.day + "@" + m.from;
function isDay(s: unknown): s is string {
  return (
    typeof s === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    shiftDay(s, 0) === s
  );
}
export function normalize(plan: CalendarPlan, moves: unknown, today: string) {
  if (!Array.isArray(moves)) return [];
  const days = new Map(plan.routine_days.map((d) => [d.id, d]));
  const seen = new Set<string>();
  const result: Move[] = [];
  for (const m of moves) {
    if (!m || typeof m.day !== "string" || !isDay(m.from) || !isDay(m.to)) continue;
    const d = days.get(m.day);
    if (
      !d ||
      d.day_type === "rest" ||
      d.weekday === null ||
      trainingWeek(m.from)[d.weekday] !== m.from ||
      m.to <= m.from ||
      m.to > shiftDay(m.from, 14) ||
      m.to < shiftDay(today, -28) ||
      seen.has(keyFor(m))
    )
      continue;
    seen.add(keyFor(m));
    result.push({ day: m.day, from: m.from, to: m.to });
  }
  return result;
}
export function calendar(
  plan: CalendarPlan,
  moves: Move[] | undefined,
  visits: Visit[],
  today: string,
): Entry[] {
  if (plan.rotate_days) return [];
  const exceptions = new Map(normalize(plan, moves, today).map((m) => [keyFor(m), m.to]));
  const monday = trainingWeek(today)[0];
  const result: Entry[] = [];
  const done = new Map(visits.map((v) => [v.day_id + "@" + v.date, v]));
  for (let i = -5; i <= 4; i++)
    for (const d of plan.routine_days) {
      if (d.weekday == null || d.day_type === "rest") continue;
      const from = shiftDay(monday, 7 * i + d.weekday);
      if (plan.created_at && from < plan.created_at) continue;
      const date = exceptions.get(keyFor({ day: d.id, from })) ?? from;
      result.push({
        day: d.id,
        name: d.name,
        from,
        date,
        plan: plan.name,
        routine: plan.id,
        visit: done.get(d.id + "@" + date),
      });
    }
  return result.sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from));
}
export function preview(
  plan: CalendarPlan,
  stored: Exceptions | undefined,
  visits: Visit[],
  today: string,
  req: ShiftRequest,
) {
  const before = normalize(plan, stored?.moves, today);
  const entries = calendar(plan, before, visits, today);
  const frozen = (e: Entry) => !!e.visit || visits.some((v) => v.active && v.day_id === e.day);
  if (req.routine !== plan.id || plan.rotate_days || (stored?.revision ?? null) !== req.revision)
    return { error: "stale" as const };
  let after: Move[];
  if (req.undo) {
    if (!stored?.previous) return { error: "stale" as const };
    after = normalize(plan, stored.previous, today);
  } else {
    const first = entries.find((e) => e.from === req.from && e.day === req.day);
    if (
      !first ||
      first.date < shiftDay(today, -7) ||
      first.date > shiftDay(today, 13) ||
      frozen(first)
    )
      return { error: "stale" as const };
    if (
      !isDay(req.to) ||
      req.to < today ||
      req.to <= first.date ||
      req.to > shiftDay(first.from, 14)
    )
      return { error: "date" as const };
    const delta = (Date.parse(req.to) - Date.parse(first.date)) / 86400000;
    const end = trainingWeek(first.date)[6];
    const replacements = new Map(before.map((m) => [keyFor(m), m]));
    for (const e of entries) {
      if (e !== first && !(req.rest && e.date > first.date && e.date <= end && !frozen(e)))
        continue;
      const to = shiftDay(e.date, delta);
      if (to > shiftDay(e.from, 14)) return { error: "date" as const };
      replacements.set(keyFor(e), { day: e.day, from: e.from, to });
    }
    after = [...replacements.values()];
  }
  const updated = calendar(plan, after, visits, today);
  const prior = new Map(entries.map((e) => [keyFor(e), e]));
  const changes = updated.flatMap((e) => {
    const old = prior.get(keyFor(e));
    return old && old.date !== e.date
      ? [{ ...e, old: old.date, locked: frozen(old) || frozen(e) }]
      : [];
  });
  if (!changes.length || changes.some((e) => e.locked)) return { error: "stale" as const };
  if (
    changes.some((e) =>
      updated.some((other) => other.date === e.date && keyFor(e) !== keyFor(other)),
    )
  )
    return { error: "occupied" as const };
  return { changes, before, after };
}

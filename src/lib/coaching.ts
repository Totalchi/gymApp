import { validSnapshot, type Snapshot, type Performed } from "./program";
import { isStandard, type Measured } from "./measurement";
export const labels = {
  light: ["Te licht", "Too easy"],
  right: ["Goed", "Just right"],
  heavy: ["Te zwaar", "Too hard"],
};
export type Rating = keyof typeof labels;
export type Relation = {
  id: string;
  client_id: string;
  coach_id: string;
  share_metrics: boolean;
  share_photos: boolean;
};
export type Coach = { id: string; name: string };
export type Review = {
  session_id: string;
  relation_id: string | null;
  comment: string;
  feeling: Rating;
  wants_reply: boolean;
  updated_at: string;
};
export type Note = {
  id: string;
  relation_id: string;
  session_id: string;
  exercise_id: string;
  exercise_name: string;
  exercise_position: number;
  set_number: number | null;
  original: Measured | null;
  body: string;
  seen: boolean;
  created_at: string;
};
export type Clip = {
  id: string;
  session_id: string;
  exercise_id: string;
  relation_id: string;
  created_at: string;
  expires_at: string;
};
export const clipFields = "id,session_id,exercise_id,relation_id,created_at,expires_at";
export type Session = {
  id: string;
  day_name: string | null;
  performed_at: string;
  user_id: string;
  workout_targets?: { plan: Snapshot } | null;
  workout_sets: Performed[];
};
export function deviations(s: Session) {
  const plan = s.workout_targets?.plan;
  if (!validSnapshot(plan)) return [];
  const work = (s.workout_sets ?? []).filter(
    (r) => r.set_type !== "warmup" && (r as { completed?: boolean }).completed !== false,
  );
  const diffs = new Set<string>();
  for (const e of plan.entries) {
    const group = work.filter((r) => r.exercise_id === e.exercise_id);
    if (plan.entries.filter((t) => t.exercise_id === e.exercise_id).length !== 1) continue;
    if (
      group.length !== e.sets ||
      group.some(
        (r) =>
          isStandard(r) &&
          !!r.unilateral === !!e.unilateral &&
          ((e.reps !== null &&
            (r.reps == null || r.reps < e.reps || r.reps > (e.reps_max ?? e.reps))) ||
            (e.weight != null && e.weight > 0 && Math.abs((r.weight ?? 0) - e.weight) > 0.001)),
      )
    )
      diffs.add(e.name);
  }
  for (const r of work)
    if (!plan.entries.some((e) => e.exercise_id === r.exercise_id))
      diffs.add(r.exercise_name || r.exercise_id);
  return [...diffs];
}
export type Check = { relation_id: string; session_id: string; checked_at: string };
export type Task = {
  session: string;
  client: string;
  date: string;
  question: boolean;
  review?: Review;
  diff: string[];
  pending: number;
  video: boolean;
};
export function tasksFor(
  relations: Relation[],
  sessions: Session[],
  reviews: Review[],
  notes: Note[],
  checks: Check[],
  clips: Clip[],
) {
  const tasks = new Map<string, Task>();
  for (const rel of relations) {
    const bySession = new Map(
      sessions.filter((s) => s.user_id === rel.client_id).map((s) => [s.id, s]),
    );
    const checked = new Map(
      checks
        .filter((c) => c.relation_id === rel.id)
        .map((c) => [c.session_id, Date.parse(c.checked_at)]),
    );
    const received = reviews.filter((r) => r.relation_id === rel.id);
    const sent = notes.filter((n) => n.relation_id === rel.id);
    const videos = clips.filter((v) => v.relation_id === rel.id);
    const add = (id: string, date: string) => {
      const t = tasks.get(id) ?? {
        session: id,
        client: rel.client_id,
        date: bySession.get(id)?.performed_at ?? date,
        question: false,
        diff: [],
        pending: 0,
        video: false,
      };
      tasks.set(id, t);
      return t;
    };
    for (const n of sent) {
      checked.set(n.session_id, Math.max(checked.get(n.session_id) ?? 0, Date.parse(n.created_at)));
      if (!n.seen) add(n.session_id, n.created_at).pending++;
    }
    for (const s of bySession.values()) {
      if (checked.has(s.id)) continue;
      const diff = deviations(s);
      if (diff.length) add(s.id, s.performed_at).diff = diff;
    }
    for (const r of received)
      if (Date.parse(r.updated_at) > (checked.get(r.session_id) ?? 0)) {
        const t = add(r.session_id, r.updated_at);
        t.question = r.wants_reply;
        t.review = r;
      }
    for (const v of videos)
      if (Date.parse(v.created_at) > (checked.get(v.session_id) ?? 0))
        add(v.session_id, v.created_at).video = true;
  }
  return [...tasks.values()].sort(
    (a, b) => Number(b.question) - Number(a.question) || Date.parse(b.date) - Date.parse(a.date),
  );
}

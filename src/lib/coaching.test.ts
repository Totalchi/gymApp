import { it, expect } from "vitest";
import { tasksFor, deviations, type Session, type Note, type Review } from "./coaching";
const rel = {
  id: "link",
  client_id: "athlete",
  coach_id: "coach",
  share_photos: false,
  share_metrics: false,
};
const base = { sets: 1, reps: 8, reps_max: 12, weight: 55 };
const row = { exercise_id: "bench", weight: 55, reps: 10, set_type: "normal", unilateral: false };
const s: Session = {
  id: "one",
  user_id: "athlete",
  day_name: "Test",
  performed_at: "2026-03-01",
  workout_sets: [row],
  workout_targets: {
    plan: {
      week: null,
      entries: [
        {
          ...base,
          exercise_id: "bench",
          name: "Bench",
          id: "move",
          unilateral: false,
          original: base,
        },
      ],
    },
  },
};
const review: Review = {
  session_id: s.id,
  relation_id: rel.id,
  comment: "Advice?",
  wants_reply: true,
  feeling: "heavy",
  updated_at: "2026-03-01",
};
const reply = {
  session_id: s.id,
  relation_id: rel.id,
  created_at: "2026-03-02",
  seen: false,
} as Note;
it("ignores rest weeks, warm-ups and reps inside the plan", () => {
  expect(tasksFor([rel], [], [], [], [], [])).toEqual([]);
  expect(
    deviations({ ...s, workout_sets: [row, { ...row, set_type: "warmup", weight: 20 }] }),
  ).toEqual([]);
  expect(deviations({ ...s, workout_sets: [{ ...row, reps: 7 }] })).toEqual(["Bench"]);
  expect(deviations({ ...s, workout_sets: [] })).toEqual(["Bench"]);
});
it("groups the request and a deviation, excludes unrelated clients and closed reviews", () => {
  const task = tasksFor(
    [rel],
    [{ ...s, workout_sets: [] }],
    [review, { ...review, relation_id: "other" }],
    [],
    [],
    [],
  );
  expect(task).toHaveLength(1);
  expect(task[0].diff).toEqual(["Bench"]);
  expect(task[0].question).toBe(true);
  expect(tasksFor([rel], [s], [{ ...review, relation_id: null }], [], [], [])).toHaveLength(0);
  expect(
    tasksFor(
      [rel],
      [s],
      [review],
      [],
      [{ session_id: s.id, relation_id: rel.id, checked_at: "2026-03-02" }],
      [],
    ),
  ).toHaveLength(0);
});
it("keeps unread messages visible and reopens for a fresh question", () => {
  const tasks = (r: Review, n: Note) => tasksFor([rel], [s], [r], [n], [], []);
  expect(tasks(review, reply)[0]).toMatchObject({ pending: 1, question: false });
  expect(tasks(review, { ...reply, seen: true })).toHaveLength(0);
  expect(tasks({ ...review, updated_at: "2026-03-04" }, reply)[0].question).toBe(true);
});

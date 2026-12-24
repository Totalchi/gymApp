import { describe, expect, it } from "vitest";
import { planGroups, validJob, type Job, type Kit, type Plan } from "./offlineTraining";

const plan: Plan = {
  id: "day",
  routineId: "plan",
  name: "Push",
  routine: "Strength",
  weekday: 1,
  entries: [
    {
      exercise_id: "bench",
      position: 0,
      sets: 2,
      warmup_sets: 1,
      reps: 8,
      reps_max: 12,
      rest: "90 sec",
      weight: 50,
      one_rep_max: null,
      rir: 2,
      superset_group: 1,
      unilateral: true,
      notes: "Keep steady",
    },
  ],
};
const kit: Kit = {
  owner: "owner",
  exercises: [],
  plans: [plan],
  favorites: [],
  previous: { bench: [{ weight: 80, reps: 11 }] },
  updated: 0,
  lang: "nl",
  unit: "kg",
};
const job: Job = {
  owner: "owner",
  sessionId: "session",
  receipt: "receipt",
  local: true,
  dayName: "Borst",
  performedAt: "2026-12-01T10:00:00Z",
  finished: "2026-12-01T11:00:00Z",
  seconds: 3600,
  notes: "notes",
  sets: [
    {
      exercise_id: "bench",
      exercise_name: "Press",
      set_number: 1,
      weight: 80,
      reps: 8,
      rir: null,
      one_rep_max: null,
      set_type: "normal",
      position: 0,
      unilateral: false,
      completed: true,
    },
  ],
};
describe("offline workout", () => {
  it("keeps warmups separate from last working sets and falls back to the plan", () => {
    const [g] = planGroups(kit, plan);
    expect(g.sets.map((s) => [s.setType, s.weight, s.reps, s.completed])).toEqual([
      ["warmup", 40, null, false],
      ["normal", 80, 11, false],
      ["normal", 50, null, false],
    ]);
  });
  it("keeps notes, unilateral work, timed rest, supersets and rep ranges", () => {
    expect(planGroups(kit, plan)[0]).toMatchObject({
      instruction: "Keep steady",
      superset: 1,
      unilateral: true,
      restSeconds: 90,
      repTarget: "8-12",
    });
  });
  it("does not mutate the plan for the next workout", () => {
    const [g] = planGroups(kit, plan);
    g.sets[1].weight = 95;
    expect(planGroups(kit, plan)[0].sets[1].weight).toBe(80);
  });
  it("accepts a complete session and bodyweight work", () => {
    expect(validJob(job)).toBe(true);
    expect(validJob({ ...job, sets: [{ ...job.sets[0], weight: null }] })).toBe(true);
  });
  it("rejects invalid sets, timestamps and duration before delivery", () => {
    for (const bad of [
      { sets: [] },
      { seconds: -1 },
      { finished: "bad date" },
      { performedAt: "" },
      { seconds: Infinity },
    ]) {
      expect(validJob({ ...job, ...bad })).toBe(false);
    }
    for (const bad of [
      { weight: -10 },
      { completed: false },
      { reps: 0 },
      { reps: 2.5 },
      { set_number: 0 },
      { position: -1 },
      { rir: -1 },
    ]) {
      expect(validJob({ ...job, sets: [{ ...job.sets[0], ...bad }] })).toBe(false);
    }
  });
  it("carries the previous measurement into every planned set without inventing warm-ups", () => {
    for (const item of [
      { measurement: "per_hand" as const, reps: 8, weight: 12 },
      { measurement: "combined" as const, reps: 8, weight: 24 },
      {
        measurement: "distance" as const,
        reps: null,
        weight: null,
        distance_m: 500,
        elapsed_s: 120,
      },
    ]) {
      const [g] = planGroups({ ...kit, previous: { bench: [item] } }, plan);
      expect(g.sets).toHaveLength(2);
      for (const s of g.sets) expect(s).toMatchObject({ ...item, completed: false });
      expect(validJob({ ...job, sets: [{ ...job.sets[0], ...item }] })).toBe(true);
    }
  });
});

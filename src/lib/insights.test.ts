import { describe, it, expect } from "vitest";
import { filterWork, pattern, reference, summarize, type WorkRow } from "./insights";
const base: WorkRow = {
  exercise_id: "a",
  exercise_name: "Press",
  exercise: { name: "Press", primary_muscles: ["chest", "chest", "triceps"] },
  session: { id: "w1", user_id: "me", completed_at: "yes", performed_at: "2026-03-29T22:15:00Z" },
  weight: 50,
  reps: 8,
  rir: 2,
  completed: true,
  set_type: "normal",
  unilateral: false,
};
const session = base.session!;
const obs = (weight: number, reps: number, topSets = 3, date = "2026-04-04") => ({
  weight,
  reps,
  topSets,
  date,
  sets: topSets,
  totalReps: reps * topSets,
});
describe("training map", () => {
  it("selects only owned finished work sets in Brussels civil days", () => {
    const rows = [
      base,
      { ...base, session: null },
      { ...base, completed: false },
      { ...base, set_type: "warmup" },
      { ...base, reps: 0 },
      ...[
        { user_id: "friend" },
        { completed_at: null },
        { performed_at: "2026-03-29T21:59:59Z" },
        { performed_at: "2026-03-30T22:00:00Z" },
      ].map((change) => ({ ...base, session: { ...session, ...change } })),
    ];
    expect(filterWork(rows, "me", "2026-03-30", "2026-03-30")).toEqual([base]);
  });
  it("counts primary muscles once each, including bodyweight work, and doubles only unilateral volume", () => {
    const report = summarize([base, { ...base, unilateral: true }, { ...base, weight: null }]);
    expect(
      report.regions.filter((r) => r.count).map((r) => [r.muscle, r.count, r.volume, r.days]),
    ).toEqual([
      ["chest", 3, 1200, 1],
      ["triceps", 3, 1200, 1],
    ]);
    expect(report.lifts[0].history[0]).toMatchObject({
      weight: 50,
      sets: 3,
      reps: 8,
      topSets: 2,
      totalReps: 24,
    });
  });
  it("keeps unmapped lifts in the coach, and separate workouts on the same day", () => {
    const report = summarize([
      base,
      {
        ...base,
        exercise: null,
        session: { ...session, id: "other", performed_at: "2026-03-29T22:31:00Z" },
        weight: 70,
      },
    ]);
    expect(report.lifts[0].history.map((r) => r.weight)).toEqual([70, 50]);
    expect(report.regions[0].count).toBe(1);
  });
  it("chooses most reps at the heaviest weight regardless of row order", () => {
    const rows = [base, { ...base, weight: 55, reps: 6 }, { ...base, weight: 55, reps: 7 }];
    expect(summarize(rows).lifts[0].history).toEqual(summarize(rows.reverse()).lifts[0].history);
    expect(summarize(rows).lifts[0].history[0]).toMatchObject({ weight: 55, reps: 7, topSets: 2 });
  });
  it("keeps all 17 selectable regions with no data", () => {
    const { regions, lifts } = summarize([]);
    expect(regions).toHaveLength(17);
    expect(lifts).toEqual([]);
  });
});
describe("coach comparisons", () => {
  it("does not mistake a change in load and reps for a strength gain", () => {
    expect(pattern([obs(80, 7), obs(70, 10)])).toBe("different");
    expect(pattern([obs(80, 10), obs(70, 10)])).toBe("heavier");
    expect(pattern([obs(0, 11), obs(0, 10)])).toBe("more");
    expect(pattern([obs(40, 5), obs(40, 9)])).toBe("fewer");
    expect(pattern([obs(40, 5)])).toBe("first");
  });
  it("requires three repeats before highlighting a stable top set", () => {
    const a = obs(60, 8);
    expect(pattern([a, a])).toBe("same");
    expect(pattern([a, a, a])).toBe("steady");
    expect(pattern([a, a, obs(55, 8)])).toBe("same");
  });
  it("abstains without three close prior sessions, no load or old history", () => {
    const a = obs(100, 9);
    expect(
      reference([a, a, a, obs(94, 8), obs(100, 9, 1), obs(100, 9, 3, "2025-01-01")]),
    ).toBeNull();
    expect(reference(Array(5).fill(obs(0, 10)))).toBeNull();
  });
  it("estimates only from the five nearest historical sessions", () => {
    const result = reference([
      obs(100, 15),
      obs(96, 31, 2),
      obs(100, 7),
      obs(100, 9),
      obs(99, 8),
      obs(98, 7),
      obs(101, 9),
    ]);
    expect(result?.typical).toBe(8);
    expect(result?.samples).toHaveLength(5);
  });
});

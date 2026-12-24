import { describe, it, expect } from "vitest";
import { starter, gear } from "./starter";
import {
  weekIndex,
  snapshot,
  resolveWeek,
  compareTargets,
  validProgram,
  type Program,
} from "./program";
import { planGroups, planSnapshot, type Kit, type Plan } from "./offlineTraining";

const item = {
  id: "e",
  name: "Bench",
  exercise_id: "bench",
  sets: 3,
  reps: 8,
  reps_max: 12,
  weight: 70,
  unilateral: false,
};
const program: Program = {
  revision: "v1",
  start_day: "2026-03-09",
  weeks: [{}, {}, {}, { e: { exercise_id: "bench", sets: 2, weight: 55 } }],
};
const target = snapshot([item], program, "2026-03-30");
const row = { exercise_id: "bench", set_type: "normal", weight: 60, reps: 10, unilateral: false };
describe("Starter plan", () => {
  it("matches days, time and equipment", () => {
    for (const equipment of gear)
      for (const minutes of [20, 35, 60]) {
        const days = starter({ equipment, days: [4, 0], minutes });
        expect(days.map((d) => d.weekday)).toEqual([0, 4]);
        expect(days[0].items).toHaveLength(minutes === 20 ? 3 : minutes === 35 ? 4 : 6);
        if (equipment === "body")
          expect(days.flatMap((d) => d.items).some((e) => e.id.includes("Dumbbell"))).toBe(false);
      }
  });
  it("rejects invalid days and empty schedules", () => {
    for (const days of [[], [1, 1], [7], [0, 1, 2, 3, 4]])
      expect(() => starter({ days, minutes: 20, equipment: "body" })).toThrow();
  });
});
describe("Week-specific training", () => {
  it("leaves other weeks unchanged across the Brussels DST transition", () => {
    expect(weekIndex(program, "2026-03-08")).toBe(-1);
    expect(resolveWeek(item, program, "2026-03-29")).toEqual(item);
    expect(resolveWeek(item, program, "2026-03-30")).toMatchObject({
      sets: 2,
      weight: 55,
      use_target_weight: true,
    });
    expect(resolveWeek(item, program, "2026-04-06")).toEqual(item);
    expect(item.weight).toBe(70);
  });
  it("does not copy a weight onto a replacement exercise", () => {
    expect(resolveWeek({ ...item, exercise_id: "curl" }, program, "2026-04-01").weight).toBe(70);
  });
  it("validates weeks, dates and values", () => {
    expect(validProgram(program.start_day, program.weeks)).toBe(true);
    expect(validProgram("2026-03-10", program.weeks)).toBe(false);
    expect(validProgram(program.start_day, Array(13).fill({}))).toBe(false);
    for (const sets of [0, -1, 1.1, 1000])
      expect(validProgram(program.start_day, [{ e: { exercise_id: "bench", sets } }])).toBe(false);
  });
  it("uses the week at offline start, including correct conversion and precedence over history", () => {
    const plan: Plan = {
      id: "day",
      name: "Push",
      weekday: 0,
      routine: "Bench",
      routineId: "r",
      program,
      entries: [
        {
          ...item,
          kg: 70,
          position: 0,
          rest: null,
          one_rep_max: null,
          rir: null,
          warmup_sets: 0,
          superset_group: null,
        },
      ],
    };
    const kit: Kit = {
      owner: "a",
      unit: "lb",
      updated: 0,
      exercises: [],
      plans: [plan],
      favorites: [],
      previous: { bench: [{ weight: 200, reps: 8 }] },
      lang: "en",
    };
    const snapshot = planSnapshot(kit, plan, "2026-03-29T22:01:00Z");
    expect(snapshot.week).toBe(4);
    const [g] = planGroups(kit, plan, snapshot);
    expect(g.sets).toHaveLength(2);
    expect(g.sets[0]).toMatchObject({ kg: 55, weight: 121.254 });
  });
});
describe("Workout review", () => {
  it("compares against the original plan and filters out warmups and within-range reps", () => {
    const result = compareTargets(target, [row, { ...row, set_type: "warmup" }]);
    expect(result.changes.map((c) => [c.field, c.goal, c.actual, c.original])).toEqual([
      ["sets", 2, 1, 3],
      ["weight", 55, 60, 70],
    ]);
  });
  it("never converts skips, assisted or mixed weight sets into new weight targets", () => {
    expect(compareTargets(target, []).changes[0].canApply).toBe(false);
    expect(compareTargets(target, [{ ...row, measurement: "assisted" }]).changes).toHaveLength(0);
    expect(compareTargets(target, [row, { ...row, weight: 65 }]).changes).toHaveLength(0);
    expect(compareTargets(target, [{ ...row, exercise_id: "leg" }]).extras).toEqual(["leg"]);
  });
});

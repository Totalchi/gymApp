import { describe, it, expect } from "vitest";
import { volumeOf, validPerformedSet } from "./training";
import { describeSet, type Measured, type Mode } from "./measurement";
import { variantBests } from "./variantRecords";
import { personalBests } from "./records";
import { period } from "./week";

const plank = { measurement: "time", elapsed_s: 45, weight: null, reps: null } as const;
const row = { ...plank, measurement: "distance", distance_m: 500, elapsed_s: 120 } as const;
const sides = { measurement: "sides", weight: 12, reps: 18, left_reps: 10, right_reps: 8 } as const;
const lift = (measurement: Mode, weight = 20, reps = 10) => ({ measurement, weight, reps });
const performance = (s: Measured) => ({
  exercise_id: "a",
  exercise_name: "A",
  unilateral: false,
  set_type: "normal",
  rir: null,
  ...s,
});
describe("Set measurements", () => {
  it("tracks seconds, distance, and distance without a duration", () => {
    for (const s of [plank, row, { ...row, elapsed_s: null }])
      expect(validPerformedSet(s)).toBe(true);
    expect(volumeOf([plank, row])).toBe(0);
    expect(describeSet(row, "lb", false)).toBe("500 m · 120 s");
  });
  it("validates the measurement, including stale fields from another mode", () => {
    for (const s of [
      { ...plank, reps: 4 },
      { ...row, weight: 1 },
      { ...plank, elapsed_s: 0 },
      { ...row, distance_m: 0 },
      { ...plank, elapsed_s: 1.2 },
      { ...sides, reps: 20 },
      { ...sides, left_reps: -1, right_reps: 19 },
      { ...sides, unilateral: true },
      { ...lift("per_hand"), elapsed_s: 20 },
      lift("added", 0),
      lift("assisted", -1),
      lift("unknown" as Mode),
    ])
      expect(validPerformedSet(s)).toBe(false);
  });
  it("distinguishes per hand from total load and keeps legacy unilateral semantics", () => {
    expect(volumeOf([sides])).toBe(216);
    expect(volumeOf([lift("per_hand", 12)])).toBe(240);
    expect(volumeOf([lift("combined", 24)])).toBe(240);
    expect(volumeOf([{ weight: 12, reps: 10, unilateral: true }])).toBe(240);
    expect(volumeOf([lift("assisted")])).toBe(0);
    expect(volumeOf([lift("added")])).toBe(200);
  });
  it("does not compare different loads, reps or measurements", () => {
    const past = [lift("assisted"), row, plank, sides].map(performance);
    const recent = [
      lift("assisted", 21),
      lift("assisted", 12, 8),
      lift("added", 22),
      { ...row, distance_m: 400, elapsed_s: 69 },
      { ...sides, weight: 13, reps: 20, left_reps: 12 },
    ].map(performance);
    expect(variantBests(recent, past)).toEqual([]);
    expect(personalBests(recent, past).records).toEqual([]);
    const improved = [
      lift("assisted", 18),
      lift("assisted", 19),
      { ...row, elapsed_s: 112 },
      { ...plank, elapsed_s: 60 },
    ].map(performance);
    expect(variantBests(improved, past).map((p) => p.metric.value)).toEqual([18, 112, 60]);
  });
  it("includes timed work in session counts without adding reps or volume", () => {
    const result = period(
      [plank, row, sides, lift("per_hand", 12), lift("assisted")].map((s) => ({
        ...performance(s),
        completed: true,
        unilateral: false,
        session: { id: "a", day_name: "A", performed_at: "2026-12-10T12:00:00Z" },
      })),
      "2026-12-10",
      7,
    );
    expect(result).toMatchObject({ sets: 5, reps: 38, loaded: 28, volume: 456 });
  });
});

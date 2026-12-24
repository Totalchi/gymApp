import { describe, expect, it } from "vitest";
import { toKg, displayKg, storedWeight, fromKg } from "./units";
import { achieved, weeklyCount, nextDay } from "./targets";
import { personalBests } from "./records";
const set = {
  exercise_id: "a",
  exercise_name: "Squat",
  session_id: "now",
  set_type: "normal",
  weight: 80,
  reps: 8,
  unilateral: false,
  rir: null,
  session: { performed_at: "2026-12-13T23:15:00Z" },
};
describe("weight storage", () => {
  it("shows a real conversion and retains the original", () => {
    expect(displayKg(80, "lb", 1)).toBe(176.4);
    expect(storedWeight(176.37, "lb", 80)).toBe(80);
    expect(storedWeight(175, "lb", 80)).toBeCloseTo(79.37866475, 8);
  });
  it("keeps a user's fractional pounds on repeated edits", () => {
    let original = toKg(176.25, "lb");
    for (let i = 0; i < 100; i++) {
      const unit = i % 2 ? "lb" : "kg";
      original = storedWeight(fromKg(original, unit), unit, original);
    }
    expect(fromKg(original, "lb")).toBe(176.25);
  });
  it("keeps zero distinct from no weight", () => {
    expect(toKg(null, "lb")).toBeNull();
    expect(fromKg(null, "lb")).toBeNull();
    expect(toKg(0, "lb")).toBe(0);
  });
});
describe("training goals", () => {
  it("counts a session once across sets using Brussels weeks", () => {
    const past = { ...set, session_id: "s1", session: { performed_at: "2026-12-13T22:59:59Z" } };
    expect(weeklyCount([set, set, past, { ...set, session_id: "more" }], "2026-12-16")).toBe(2);
  });
  it("counts actual reps even for bodyweight and ignores warm-ups", () => {
    expect(
      achieved(
        [set, { ...set, weight: null, reps: 12 }, { ...set, reps: 25, set_type: "warmup" }],
        "a",
      ),
    ).toBe(12);
  });
  it("selects only the best weight that reached the target", () => {
    expect(
      achieved(
        [set, { ...set, weight: 100, reps: 6 }, { ...set, exercise_id: "b", weight: 100 }],
        "a",
        8,
      ),
    ).toBe(80);
  });
  const days = ["A", "rest", "B", "C"].map((id, day_order) => ({
    id,
    day_order,
    day_type: id === "rest" ? "rest" : "custom",
  }));
  it("rotates over non-rest days and ignores unrelated workouts", () => {
    expect(nextDay(days, [{ day_id: "other" }, { day_id: "B" }])?.id).toBe("C");
    expect(nextDay(days, [{ day_id: "A" }])?.id).toBe("B");
    expect(nextDay(days, [{ day_id: "C" }])?.id).toBe("A");
    expect(nextDay(days, [])?.id).toBe("A");
    expect(nextDay([days[1]], [])).toBeNull();
  });
});
describe("personal records", () => {
  it("distinguishes baseline from a PR and ignores warm-ups", () => {
    expect(personalBests([set], [])).toEqual({ first: ["Squat"], records: [] });
    expect(
      personalBests([set, { ...set, set_type: "warmup", weight: 200 }], [set]).records,
    ).toHaveLength(0);
  });
  it("compares whole-session volume not the sum of all history", () => {
    const result = personalBests([set, set], [set, { ...set, session_id: "other" }]);
    expect(result.records).toMatchObject([{ kind: "volume", previous: 640, current: 1280 }]);
  });
  it("only credits a rep record at the same weight", () => {
    const heavier = personalBests([{ ...set, weight: 85 }], [set]);
    expect(heavier.records.map((r) => r.kind)).toEqual(["weight", "volume", "e1rm"]);
    const reps = personalBests([{ ...set, reps: 10 }], [set]);
    expect(reps.records.find((r) => r.kind === "reps")).toMatchObject({
      at: 80,
      current: 10,
      previous: 8,
    });
  });
  it("separates unilateral work and counts both sides", () => {
    expect(personalBests([{ ...set, unilateral: true }], [set]).records).toHaveLength(0);
    expect(
      personalBests(
        [{ ...set, unilateral: true, reps: 10 }],
        [{ ...set, unilateral: true }],
      ).records.find((r) => r.kind === "volume")?.current,
    ).toBe(1600);
  });
  it("uses a record on the last row of a large history", () => {
    const history = Array.from({ length: 2501 }, (_, i) => ({
      ...set,
      weight: i === 2500 ? 110 : 60,
      session_id: String(i),
    }));
    expect(personalBests([set], history).records).toHaveLength(0);
    expect(achieved(history, "a", 8)).toBe(110);
  });
});

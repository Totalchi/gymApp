import { describe, expect, it } from "vitest";
import { gymDay, trainingWeek, trainingStreak, validPerformedSet, volumeOf } from "./training";

describe("Training calendar", () => {
  it("uses Brussels midnight in both seasons", () => {
    expect(gymDay("2026-07-12T22:30:00Z")).toBe("2026-07-13");
    expect(gymDay("2026-12-12T22:30:00Z")).toBe("2026-12-12");
  });
  it("starts on Monday across a year boundary", () => {
    const week = trainingWeek("2027-01-03");
    expect(week[0]).toBe("2026-12-28");
    expect(week[6]).toBe("2027-01-03");
  });
  it("counts unique days and allows today to be unfinished", () => {
    expect(trainingStreak(new Set(["2026-03-28", "2026-03-29", "2026-03-29"]), "2026-03-30")).toBe(
      2,
    );
    expect(trainingStreak(new Set(["2026-03-28"]), "2026-03-30")).toBe(0);
  });
});
describe("Set logging", () => {
  it("skips unchecked sets and counts both sides", () => {
    expect(
      volumeOf([
        { weight: 20, reps: 8, unilateral: true },
        { weight: 90, reps: 5, completed: false },
        { weight: 60, reps: 5 },
      ]),
    ).toBe(620);
  });
  it("accepts bodyweight and decimal loads", () => {
    expect(validPerformedSet({ weight: null, reps: 12 })).toBe(true);
    expect(validPerformedSet({ weight: 22.5, reps: 8, rir: 0 })).toBe(true);
  });
  it.each([null, 0, -1, 2.5, NaN])("rejects invalid completed reps %s", (reps) => {
    expect(validPerformedSet({ weight: 60, reps })).toBe(false);
  });
  it("rejects negative RIR and nonfinite loads", () => {
    expect(validPerformedSet({ weight: 10, reps: 6, rir: -1 })).toBe(false);
    expect(validPerformedSet({ weight: Infinity, reps: 6 })).toBe(false);
  });
});

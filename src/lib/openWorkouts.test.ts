import { describe, expect, it } from "vitest";
import { justStarted, type OpenWorkout } from "./openWorkouts";

const now = Date.parse("2026-12-25T10:00:00Z");
const open = (extra: Partial<OpenWorkout> = {}): OpenWorkout => ({
  id: "a",
  day_id: "push",
  day_name: "Push",
  performed_at: "2026-12-25T09:59:58Z",
  workout_sets: [{ completed: false }],
  ...extra,
});

describe("justStarted", () => {
  it("recognises a second tap on the same day", () => {
    expect(justStarted([open()], "push", "Push", now)?.id).toBe("a");
    expect(justStarted([open({ day_id: null })], null, "Push", now)?.id).toBe("a");
  });
  it("leaves another day, older or already logged workouts to the user", () => {
    expect(justStarted([open()], "pull", "Pull", now)).toBeUndefined();
    expect(justStarted([open({ day_id: null })], null, "Vrij", now)).toBeUndefined();
    expect(
      justStarted([open({ performed_at: "2026-12-25T09:50:00Z" })], "push", "Push", now),
    ).toBeUndefined();
    expect(
      justStarted([open({ workout_sets: [{ completed: true }] })], "push", "Push", now),
    ).toBeUndefined();
  });
});

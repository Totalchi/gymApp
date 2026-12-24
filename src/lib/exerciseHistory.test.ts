import { describe, expect, it } from "vitest";
import { setsBySession, type HistorySet } from "./exerciseHistory";

const row = (over: Partial<HistorySet> = {}): HistorySet => ({
  weight: 50,
  reps: 10,
  rir: null,
  set_type: "normal",
  set_number: 1,
  position: 0,
  unilateral: false,
  session: { id: "a", performed_at: "2026-03-01T10:00:00Z" },
  ...over,
});

describe("sets per session", () => {
  it("restores the performed order and labels warmups and failure sets", () => {
    const [s] = setsBySession([
      row({ set_number: 3, set_type: "failure" }),
      row({ set_number: 1, set_type: "warmup", weight: 20 }),
      row({ set_number: 4 }),
      row({ set_number: 2 }),
    ]);
    expect(s.sets.map((x) => x.label)).toEqual(["W", "1", "F", "3"]);
    expect(s.volume).toBe(1500);
  });
  it("counts both sides and lists the newest workout first", () => {
    const list = setsBySession([
      row({ unilateral: true }),
      row({ session: { id: "b", performed_at: "2026-03-08T10:00:00Z" } }),
    ]);
    expect(list.map((s) => [s.id, s.volume])).toEqual([
      ["b", 500],
      ["a", 1000],
    ]);
  });
  it("keeps bodyweight and timed sets but drops empty rows", () => {
    const [s] = setsBySession([
      row({ weight: null, reps: 12 }),
      row({ set_number: 2, measurement: "time", weight: null, reps: null, elapsed_s: 60 }),
      row({ set_number: 3, reps: null }),
    ]);
    expect(s.sets).toHaveLength(2);
    expect(s.volume).toBe(0);
  });
});

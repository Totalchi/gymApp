import { describe, expect, it } from "vitest";
import { swapRows, copyForward, elapsedSeconds, warmups } from "./liftTools";
import { extraSet, type SetRow } from "./setEntry";
import { allPages } from "./pages";
import { calcPlates } from "./plates";
import { suggestProgression } from "./progression";
const row = (x: Partial<SetRow> = {}) => ({ ...extraSet([]), ...x });
const done = row({ weight: "80", reps: "11", rir: "2", completed: true });
describe("training continuity", () => {
  it("leaves all completed work on the original exercise", () => {
    const warm = row({ completed: true, setType: "warmup", reps: "6", weight: "40" });
    expect(swapRows([warm, done, row({ weight: "80", reps: "10", rir: "1" })])).toEqual({
      kept: [warm, done],
      remaining: [row()],
    });
  });
  it("adds a blank set when swapping after all sets", () => {
    expect(swapRows([done])).toEqual({ kept: [done], remaining: [row()] });
  });
  it("copies only to future incomplete regular sets without changing the source", () => {
    const rows = [
      row(),
      done,
      row({ rir: "1" }),
      row({ setType: "drop" }),
      done,
      row({ setType: "warmup" }),
    ];
    const next = copyForward(rows, 1, "both");
    expect(next[2]).toEqual(row({ weight: "80", reps: "11" }));
    expect(rows[2].rir).toBe("1");
    for (const i of [0, 1, 3, 4, 5]) expect(next[i]).toBe(rows[i]);
  });
  it("keeps the other field when a single value is copied", () => {
    const rows = [done, row({ weight: "70", reps: "8" })];
    expect(copyForward(rows, 0, "weight")[1]).toEqual(row({ weight: "80", reps: "8" }));
    expect(copyForward(rows, 0, "reps")[1]).toEqual(row({ weight: "70", reps: "11" }));
  });
  it("accounts for previous breaks while paused and resumed", () => {
    expect(elapsedSeconds(2000, 3000, 12000, 50000)).toBe(7);
    expect(elapsedSeconds(2000, 41000, null, 53000)).toBe(10);
    expect(elapsedSeconds(2000, 3000, null, 1000)).toBe(0);
  });
  it("rounds warmups without duplicate or working weights", () => {
    expect(warmups(100, 2.5, "40,60,80").map((r) => r.weight)).toEqual(["40", "60", "80"]);
    expect(warmups(10, 2.5, "40 41 99")).toEqual([row({ setType: "warmup", weight: "5" })]);
    for (const s of ["50 40", "45 100", "", "0 30", "Infinity"])
      expect(warmups(100, 2.5, s)).toEqual([]);
  });
});
describe("workload and gear", () => {
  const top = { weight: 80, reps: 12 },
    back = { weight: 75, reps: 8 },
    goal = { repLow: 8, repHigh: 12 };
  it("does not recommend an increase on incomplete or mixed straight sets", () => {
    for (const prev of [[top], [top, back, back]])
      expect(suggestProgression(prev, goal, 1.25, "all", 3)?.kind).toBe("hold");
  });
  it("honours selected increments for both strategies", () => {
    expect(suggestProgression([top, back, back], goal, 1.25, "top", 3)?.weight).toBe(81.25);
    expect(suggestProgression([top, top, top], goal, 5, "all", 3)?.weight).toBe(85);
  });
  it("never allocates unavailable pairs", () => {
    expect(calcPlates(100, 20, [20, 10], { 20: 1, 10: 1 })).toEqual({
      achievable: 80,
      leftover: 10,
      perSide: [
        { plate: 20, count: 1 },
        { plate: 10, count: 1 },
      ],
    });
    expect(calcPlates(80, 20, [20, 15, 10], { 20: 1, 10: 0, 15: 2 }).perSide).toEqual([
      { plate: 15, count: 2 },
    ]);
  });
});
describe("full history", () => {
  it("gets 2501 rows with inclusive ranges and no gaps", async () => {
    const rows = Array.from({ length: 2501 }, (_, i) => i);
    expect(
      await allPages(async (from, to) => ({ data: rows.slice(from, to + 1), error: null })),
    ).toEqual(rows);
  });
  it("fails if any page is missing", async () => {
    await expect(
      allPages(
        async (from) => (from ? { data: null, error: "oops" } : { data: [1, 2], error: null }),
        2,
      ),
    ).rejects.toThrow("Incomplete history");
  });
});
import { timePlan } from "./liftTools";
import { alternatives, readGear } from "./gear";
import { gymDay } from "./training";
describe("time budgets and facilities", () => {
  const ex = (id: string) => ({
    exerciseId: id,
    name: id,
    restSeconds: 90,
    sets: [row(), row(), row()],
  });
  it("preserves complete supersets, priorities and in-progress lifts", () => {
    const plan = timePlan(
      [
        ex("a"),
        { ...ex("b"), superset: 1 },
        { ...ex("c"), superset: 1 },
        { ...ex("d"), sets: [done, row(), row()] },
      ],
      10,
      ["c"],
      90,
    );
    expect([...plan.kept]).toEqual([1, 2, 3]);
    expect(plan.minutes).toBeGreaterThan(10);
  });
  it("keeps open work even if a short session already has completed lifts", () => {
    expect([...timePlan([{ ...ex("a"), sets: [done] }, ex("b")], 1, [], 90).kept]).toEqual([0, 1]);
  });
  it("keeps closest movement with available equipment and matching muscles", () => {
    const base = {
      name: "Bench Press",
      id: "a",
      primary_muscles: ["chest"],
      equipment: "barbell",
      force: "push",
      mechanic: "compound",
      category: "strength",
    };
    const options = alternatives(
      [
        base,
        { ...base, id: "b", equipment: "machine" },
        { ...base, id: "c", equipment: "dumbbell", name: "Dumbbell Fly" },
        { ...base, id: "d", equipment: "dumbbell", name: "Dumbbell Press" },
        { ...base, id: "e", equipment: "dumbbell", primary_muscles: ["shoulders"] },
      ],
      "a",
      ["dumbbell"],
    );
    expect(options.map((o) => o.id)).toEqual(["d", "c"]);
  });
  it("drops unknown equipment when restoring device preferences", () => {
    expect(
      readGear(JSON.stringify({ place: "home", home: ["dumbbell", "unknown"], gym: [] })).home,
    ).toEqual(["dumbbell"]);
  });
  it("uses the Brussels date at 00:15 in winter and summer", () => {
    expect(gymDay("2026-07-14T22:15:00Z")).toBe("2026-07-15");
    expect(gymDay("2026-12-19T23:15:00Z")).toBe("2026-12-20");
  });
});

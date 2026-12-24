import { describe, expect, it } from "vitest";
import { moveLift, roundsOf, runs, supersetTags } from "./supersets";

const lift = (name: string, superset: number | null = null) => ({ name, superset });
const names = (r: ReturnType<typeof moveLift<ReturnType<typeof lift>>>) =>
  r?.groups.map((g) => g.name).join("");

describe("superset blocks", () => {
  const plan = [lift("a"), lift("b", 4), lift("c", 4), lift("d")];
  it("groups neighbours and ignores a lift without partners", () => {
    expect(runs(plan).map((r) => r.members)).toEqual([[0], [1, 2], [3]]);
    expect(runs([lift("a", 2), lift("b")])[0].superset).toBeNull();
  });
  it("keeps adjacent but different supersets apart", () => {
    const both = [lift("a", 1), lift("b", 1), lift("c", 2), lift("d", 2)];
    expect(runs(both).map((r) => r.members)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(supersetTags(both)).toEqual(["A1", "A2", "B1", "B2"]);
  });
  it("continues numbering when another lift sits in between", () => {
    expect(supersetTags([lift("a", 1), lift("x"), lift("b", 1)])).toEqual(["A1", null, "A2"]);
  });
  it("never splits a superset while reordering", () => {
    expect(names(moveLift(plan, 0, 1))).toBe("bcad");
    expect(moveLift(plan, 0, 1)?.index).toBe(2);
    expect(names(moveLift(plan, 1, 1))).toBe("acbd");
    expect(names(moveLift(plan, 1, -1))).toBe("bcad");
    expect(names(moveLift(plan, 2, 1))).toBe("adbc");
    expect(moveLift(plan, 0, -1)).toBeNull();
    expect(moveLift(plan, 3, 1)).toBeNull();
  });
});

describe("superset rounds", () => {
  const block = (done: boolean[], warmup = false) => ({
    superset: 1,
    sets: [
      ...(warmup ? [{ setType: "warmup", completed: false }] : []),
      ...done.map((completed) => ({ setType: "normal", completed })),
    ],
  });
  it("counts a round once every lift has done it", () => {
    expect(roundsOf([block([true, true, false], true), block([true, false, false])], 1)).toEqual({
      done: 1,
      total: 3,
    });
  });
  it("supports unequal set counts", () => {
    expect(roundsOf([block([true]), block([true, true])], 1)).toEqual({ done: 2, total: 2 });
  });
});

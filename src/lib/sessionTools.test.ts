import { describe, it, expect } from "vitest";
import { calcPlates, LB_PLATES } from "./plates";
import { afterSet } from "./supersets";

describe("plate selection", () => {
  it("can skip a larger plate to get an exact load", () => {
    expect(calcPlates(80, 20, [20, 15]).perSide).toEqual([{ plate: 15, count: 2 }]);
  });
  it("never rounds up a requested load", () => {
    expect(calcPlates(82, 20).achievable).toBe(80);
    expect(calcPlates(51.5, 15, [10, 5]).achievable).toBe(45);
  });
  it("handles a bare bar and invalid entries", () => {
    expect(calcPlates(20, 20).perSide).toEqual([]);
    expect(calcPlates(Infinity, 15).perSide).toEqual([]);
    expect(calcPlates(90, 20, [0, -1]).achievable).toBe(20);
  });
  it("distinguishes pounds from kilos", () => {
    expect(calcPlates(225, 45, LB_PLATES).perSide).toEqual([{ plate: 45, count: 2 }]);
    expect(calcPlates(62.5, 20).perSide).toEqual([
      { plate: 20, count: 1 },
      { plate: 1.25, count: 1 },
    ]);
  });
});
describe("superset transitions", () => {
  const group = (n: number, done = 0) => ({
    superset: 1,
    sets: Array.from({ length: n }, (_, i) => ({ setType: "normal", completed: i < done })),
  });
  it("advances until the round is finished", () => {
    expect(afterSet([group(2), group(2), group(2)], 0, 0)).toEqual({ target: 1, rest: false });
    expect(afterSet([group(2, 1), group(2), group(2)], 1, 0)).toEqual({ target: 2, rest: false });
    expect(afterSet([group(2, 1), group(2, 1), group(2)], 2, 0)).toEqual({ target: 0, rest: true });
  });
  it("allows unequal lengths and out-of-order completion", () => {
    expect(afterSet([group(1, 1), group(2, 1)], 1, 1)).toEqual({ target: -1, rest: true });
    expect(afterSet([group(1), group(1)], 1, 0)).toEqual({ target: 0, rest: false });
  });
  it("does not shift rounds because of warmups or unrelated exercises", () => {
    const a = group(2);
    a.sets.unshift({ setType: "warmup", completed: false });
    const groups = [a, { ...group(1), superset: 2 }, group(1)];
    expect(afterSet(groups, 0, 0).rest).toBe(true);
    expect(afterSet(groups, 0, 1)).toEqual({ target: 2, rest: false });
    expect(afterSet(groups, 1, 0)).toEqual({ target: -1, rest: true });
  });
});

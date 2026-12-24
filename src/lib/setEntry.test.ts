import { describe, it, expect } from "vitest";
import {
  presetFor,
  extraSet,
  changeValue,
  repOptions,
  seedUntouched,
  type SetRow,
} from "./setEntry";
const first: SetRow = {
  weight: "72.5",
  reps: "9",
  oneRm: "100",
  completed: true,
  setType: "normal",
  rir: "1",
};
const empty = extraSet([]);
describe("fast set entry", () => {
  it("copies work values, never completion or RIR", () => {
    expect(extraSet([first])).toEqual({ ...first, completed: false, rir: "" });
    expect(extraSet([first, { ...first, weight: "80", completed: false }]).weight).toBe("72.5");
  });
  it("does not turn a warm-up or drop into a working set", () => {
    const warm = { ...first, weight: "20", setType: "warmup" as const };
    expect(extraSet([warm])).toEqual(empty);
    expect(extraSet([first, { ...warm, setType: "drop" }]).weight).toBe("72.5");
  });
  it("accepts fractional loads and never produces negative inputs", () => {
    expect(changeValue("72,5", 1.25)).toBe("73.75");
    expect(changeValue("0.3", -0.1)).toBe("0.2");
    expect(changeValue("", -1)).toBe("0");
    expect(changeValue("1", -1, 1)).toBe("1");
  });
  it("offers both ends of a range without duplicate chips", () => {
    expect(repOptions("5-7")).toEqual([5, 7, 8, 10, 12]);
    expect(repOptions("8-10")).toEqual([6, 8, 10, 12, 15]);
  });
  it("can seed unloaded work without finishing a set", () => {
    expect(seedUntouched([empty], { reps: 12, weight: null })).toEqual([{ ...empty, reps: "12" }]);
  });
  it("a late history response cannot replace a typed value or a completed set", () => {
    for (const row of [
      { ...empty, reps: "7" },
      { ...empty, weight: "0" },
      { ...empty, rir: "2" },
      first,
    ]) {
      expect(seedUntouched([row], { reps: 10, weight: 55 })).toEqual([row]);
    }
  });
});

it("takes only known routine presets and keeps the existing 3×10 default", () => {
  expect(presetFor("4x8")).toEqual([4, 8]);
  expect(presetFor("99999x0")).toEqual([3, 10]);
  expect(presetFor(null)).toEqual([3, 10]);
});

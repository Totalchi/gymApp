import { expect, it } from "vitest";
import { sample } from "./quality";
it("retains only counters and ignores invalid timings", () => {
  const zero = { opens: 0, milliseconds: 0, attempts: 0, failures: 0 };
  const t = sample(sample(sample(sample(zero, 123.4), "ok"), "failed"), -1);
  expect(t).toEqual({ opens: 1, milliseconds: 123, attempts: 2, failures: 1 });
  expect(sample(t, NaN)).toEqual(t);
});

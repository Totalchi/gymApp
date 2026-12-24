import { describe, expect, it } from "vitest";
import {
  calendar,
  normalize,
  preview,
  type CalendarPlan,
  type ShiftRequest,
  type Visit,
} from "./calendar";
import { compareWeeks, type WeekSet } from "./week";
import { inventoryFor } from "./plates";
import { warmups } from "./liftTools";

const today = "2026-03-26";
const plan: CalendarPlan = {
  id: "p",
  name: "Plan",
  routine_days: [2, 4, 0].map((weekday, i) => ({
    id: "d" + i,
    name: "Day" + i,
    weekday,
    day_type: "pull",
  })),
};
const req: ShiftRequest = {
  routine: "p",
  day: "d0",
  from: "2026-03-25",
  to: today,
  rest: false,
  revision: null,
  undo: false,
};
const visit: Visit = { day_id: "d0", day_name: "A", date: req.from, active: false, id: "s1" };
describe("dated calendar", () => {
  it("leaves a template untouched and matches the new date to its session", () => {
    const move = preview(plan, undefined, [], today, req);
    expect(move.changes?.length).toBe(1);
    const items = calendar(plan, move.after, [{ ...visit, date: today }], today);
    expect(items.find((e) => e.from === req.from)?.visit?.id).toBe("s1");
    expect(items.find((e) => e.from === "2026-04-01")?.date).toBe("2026-04-01");
    expect(plan.routine_days[0].weekday).toBe(2);
  });
  it("moves only the remaining week across a daylight saving boundary", () => {
    const move = preview(plan, undefined, [], today, { ...req, to: "2026-03-27", rest: true });
    expect(move.changes?.map((e) => e.date)).toEqual(["2026-03-27", "2026-03-29"]);
    expect(move.after?.length).toBe(2);
    expect(preview(plan, undefined, [], today, { ...req, to: "2026-03-27" }).error).toBe(
      "occupied",
    );
    expect(
      preview(plan, undefined, [], today, { ...req, rest: true, to: "2026-03-28" }).error,
    ).toBe("occupied");
  });
  it("prevents moving completed or running sessions", () => {
    expect(preview(plan, undefined, [visit], today, req).error).toBe("stale");
    expect(
      preview(plan, undefined, [{ ...visit, date: today, active: true }], today, req).error,
    ).toBe("stale");
    expect(preview(plan, undefined, [{ ...visit, date: today }], today, req).error).toBe("stale");
  });
  it("undo checks the revision and the latest session status", () => {
    const stored = {
      routine_id: "p",
      revision: "v1",
      moves: preview(plan, undefined, [], today, req).after!,
      previous: [],
    };
    const undo = { ...req, undo: true, revision: "v1" };
    expect(preview(plan, stored, [], today, req).error).toBe("stale");
    expect(preview(plan, stored, [], today, undo).after).toEqual([]);
    expect(preview(plan, stored, [{ ...visit, date: today }], today, undo).error).toBe("stale");
  });
  it("ignores deleted days, rotations, stale weekdays and malformed values", () => {
    expect(calendar({ ...plan, rotate_days: true }, [], [], today)).toEqual([]);
    expect(
      calendar({ ...plan, created_at: today }, [], [], today).some((e) => e.date < today),
    ).toBe(false);
    expect(
      normalize(
        plan,
        [
          null,
          {},
          { day: "d0", from: "2026-03-27", to: "2026-03-28" },
          { day: "?", from: req.from, to: today },
        ],
        today,
      ),
    ).toEqual([]);
    expect(preview(plan, undefined, [], today, { ...req, to: "2026-02-31" }).error).toBe("date");
    expect(preview(plan, undefined, [], today, { ...req, to: "2026-04-09" }).error).toBe("date");
  });
  it("prevents a second move from duplicating an occurrence", () => {
    const stored = {
      routine_id: "p",
      revision: "v1",
      moves: preview(plan, undefined, [], today, req).after!,
      previous: [],
    };
    const move = preview(plan, stored, [], today, { ...req, revision: "v1", to: "2026-03-28" });
    expect(move.after).toEqual([{ day: "d0", from: req.from, to: "2026-03-28" }]);
  });
});
const row: WeekSet = {
  session: { id: "a", day_name: "A", performed_at: "2026-03-25T23:10:00Z" },
  exercise_id: "bench",
  exercise_name: "Bench",
  reps: 9,
  weight: 25,
  completed: true,
  set_type: "normal",
  unilateral: false,
};
const earlier = {
  ...row,
  session: { ...row.session, id: "b", performed_at: "2026-03-19T13:00:00Z" },
  reps: 7,
};
describe("equal period comparison", () => {
  it("uses Brussels midnight and identifies the actual two sessions", () => {
    const { gain, prior, current } = compareWeeks(
      [row, earlier, { ...row, set_type: "warmup", reps: 42 }, { ...row, completed: false }],
      today,
    );
    expect(gain).toMatchObject({ from: 7, to: 9, id: "a", before: "b" });
    expect(prior.sets).toBe(1);
    expect(current.volume).toBe(225);
    expect(current.sessions.get("a")?.date).toBe(today);
  });
  it("counts sides and distinct days, excludes unloaded reps from mean load", () => {
    const { gain, current } = compareWeeks(
      [
        { ...row, unilateral: true },
        earlier,
        { ...row, weight: null, session: { ...row.session, id: "c" } },
      ],
      today,
    );
    expect(current.days).toBe(1);
    expect(current.sessions.size).toBe(2);
    expect(current.reps).toBe(27);
    expect(current.volume).toBe(450);
    expect(current.weight).toBe(25);
    expect(gain).toBeNull();
  });
  it("does not compare different loads or invent a baseline", () => {
    expect(compareWeeks([{ ...row, weight: 30 }, earlier], today).gain).toBeNull();
    expect(compareWeeks([row], today).prior.weight).toBeNull();
  });
});
describe("bar and inventory warm-ups", () => {
  const gear = { bar: 20, plates: [20, 15], limits: { 20: 1, 15: 2 } };
  it("uses real pairs, including non-greedy combinations", () => {
    expect(warmups(100, 2.5, "10 20 40 60 80 81", gear).map((r) => r.weight)).toEqual([
      "20",
      "60",
      "80",
    ]);
  });
  it("skips loads below the bar and deduplicates results", () => {
    expect(warmups(20, 1, "40 60 80", gear)).toEqual([]);
    expect(
      warmups(100, 1, "40 50 80", { ...gear, limits: { 20: 0, 15: 1 } }).map((r) => r.weight),
    ).toEqual(["20", "50"]);
  });
  it("separates pounds from kilograms and rejects bad settings", () => {
    expect(inventoryFor("lb", JSON.stringify(gear)).bar).toBe(45);
    expect(inventoryFor("kg", "{").bar).toBe(20);
    expect(inventoryFor("kg", JSON.stringify(gear))).toEqual(gear);
  });
});

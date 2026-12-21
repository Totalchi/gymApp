import { it, expect } from "vitest";
import { readCsv, example } from "./importCsv";
import { compareRows, keyFor, metric, type Attempt } from "./comparison";
import { restorePreview, tables, counts, type Archive } from "./transfer";
const catalog = [
  { id: "press", name: "Leg Press" },
  { id: "fly", name: 'Press, "A"' },
];
it("handles BOM, escaped quotes, CRLF, decimal commas and lb", () => {
  const a = readCsv(
    '\uFEFFdatum,dag,oefening,set,reps,gewicht,opslageenheid\r\n2026-03-29,Push,"Press, ""A""",1,8,100,lb',
    catalog,
  );
  expect(a.errors).toEqual([]);
  expect(a.batches[0].sets[0].weight).toBeCloseTo(45.359237);
  expect(
    readCsv(example.replaceAll(",", ";").replace("75;", "75,5;"), catalog).batches[0].sets[0]
      .weight,
  ).toBe(75.5);
});
it("flags duplicates, unknown names, impossible dates and malformed columns", () => {
  expect(readCsv(example.replace(",2,", ",1,"), catalog).errors).toEqual([3]);
  expect(readCsv(example.replaceAll("Leg Press", "Mystery"), catalog).unknown).toEqual(["Mystery"]);
  expect(readCsv(example.replace("2026-01-15", "2026-02-31"), catalog).errors).toEqual([2]);
  expect(() => readCsv('datum,"x', catalog)).toThrow();
  expect(readCsv(example.replace("75,", "-1,"), catalog).errors).toEqual([2]);
});
it("retains stored kg on export and validates timed measurements", () => {
  const file =
    "datum,dag,oefening,set,type,reps,gewicht,1rm,rir,training_id,tijdstip,duur_seconden,oefening_id,positie,eenzijdig,opslageenheid,invoereenheid,ingevoerd_gewicht,meetwijze,tijd_seconden,afstand_m,links_reps,rechts_reps,volume_kg\n2026-07-15,A,Leg Press,1,normal,5,50,,,s,2026-07-14T22:15:00Z,80,press,0,0,kg,lb,110.23,standard,,,,,250\n2026-07-15,A,Leg Press,2,normal,,,,,s,2026-07-14T22:15:00Z,80,press,0,0,kg,,,distance,90,500,,,0";
  const out = readCsv(file, catalog);
  expect(out.errors).toEqual([]);
  expect(out.batches[0].sets.map((s) => s.weight)).toEqual([50, null]);
  expect(out.batches[0].sets[1].distance_m).toBe(500);
});
it("keeps stations, execution, unilateral sets, assistance and variants distinct", () => {
  const s: Attempt = {
    date: "2026-03-29",
    exercise_id: "bench",
    session_id: "s1",
    exercise_name: "Bench",
    reps: 8,
    weight: 55,
  };
  const r = [
    s,
    { ...s, unilateral: true },
    { ...s, session_id: "s2" },
    { ...s, exercise_id: "paused" },
  ];
  const labels = new Map([[keyFor(s), { ...s, place: "Gent", station: "A4", variation: "Slow" }]]);
  const empty = { place: "", station: "", variation: "" };
  expect(compareRows(r, labels, "bench", "", "standard", empty)).toHaveLength(2);
  expect(compareRows(r, labels, "bench", "paused", "standard", empty)).toHaveLength(3);
  expect(
    compareRows(r, labels, "bench", "paused", "standard", { ...empty, station: "A4" }),
  ).toEqual([[s]]);
  expect(
    metric([
      { ...s, measurement: "assisted" },
      { ...s, measurement: "assisted", weight: 42 },
    ]),
  ).toBe(42);
});
const base = {
  ...Object.fromEntries(tables.map((t) => [t, []])),
  format: "gymapp-v1",
  account: "abc",
  created: "2026-01-01",
  preferences: {},
} as unknown as Archive;
it("remaps foreign ids and nested weekly targets, leaves ordinary text and existing sessions intact", () => {
  const a = {
    ...base,
    workout_sessions: [{ id: "sid", notes: "sid" }],
    workout_sets: [{ id: "set1", session_id: "sid", exercise_id: "custom_1" }],
    exercises: [{ id: "custom_1" }],
    routines: [{ id: "rid" }],
    routine_days: [{ id: "day", routine_id: "rid" }],
    routine_exercises: [{ id: "assignment", day_id: "day" }],
    routine_programs: [{ routine_id: "rid", weeks: [{ assignment: { exercise_id: "custom_1" } }] }],
  } as unknown as Archive;
  const file = { data: a, photos: {}, counts: counts(a) };
  const p = restorePreview(file, { ...base, account: "another" }).data;
  expect(p.workout_sets[0].session_id).toBe(p.workout_sessions[0].id);
  expect(p.workout_sessions[0].notes).toBe("sid");
  expect(p.workout_sets[0].exercise_id).toBe(p.exercises[0].id);
  expect(p.routine_programs[0].weeks).toEqual([
    { [p.routine_exercises[0].id]: { exercise_id: p.exercises[0].id } },
  ]);
  expect(restorePreview(file, a).data.workout_sets.length).toBe(0);
  expect(() => restorePreview(file, { ...a, account: "different" })).toThrow("occupied");
  expect(() =>
    restorePreview({ ...file, counts: { ...file.counts, workout_sets: 4 } }, base),
  ).toThrow();
});

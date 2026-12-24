import { measureFields, isStandard, special, type Measurement } from "./measurement";
import type { SetType } from "./types";
export interface SetRow extends Measurement {
  kg?: number | null;
  maxKg?: number | null;
  source?: "kg" | "lb" | null;
  reps: string;
  weight: string;
  oneRm: string;
  rir: string;
  setType: SetType;
  completed: boolean;
}

// The new set never inherits completion or exertion. Warm-ups and drops
// must not silently become the default for a normal working set.
export function extraSet(rows: SetRow[]): SetRow {
  const last =
    rows.findLast((s) => s.setType === "normal" && s.completed) ??
    rows.findLast((s) => s.setType === "normal") ??
    rows.findLast((s) => s.setType === "failure");
  return {
    ...(last && !isStandard(last) ? measureFields(last) : {}),
    reps: last?.reps ?? "",
    weight: last?.weight ?? "",
    oneRm: last?.oneRm ?? "",
    rir: "",
    setType: "normal",
    completed: false,
  };
}

export function changeValue(current: string, delta: number, min = 0) {
  const n = Number(current.replace(",", "."));
  const result = Math.max(min, (Number.isFinite(n) ? n : 0) + delta);
  return String(Math.round(result * 1000) / 1000);
}
export function repOptions(target: string | null) {
  const values = (target?.match(/\d+/g) ?? []).map(Number).filter((x) => x > 0);
  return [...new Set([...values, 8, 10, 12, 6, 15])].slice(0, 5).sort((a, b) => a - b);
}
export function seedUntouched(
  rows: SetRow[],
  prev:
    (Measurement & { kg?: number | null; weight: number | null; reps: number | null }) | undefined,
) {
  const first = rows[0];
  if (
    !prev ||
    (!special(prev) && (!prev.reps || prev.reps < 1)) ||
    !first ||
    !isStandard(first) ||
    rows.length !== 1 ||
    first.completed ||
    first.setType !== "normal" ||
    first.weight ||
    first.reps ||
    first.rir
  )
    return rows;
  return [
    {
      ...first,
      ...(prev.kg != null ? { kg: prev.kg } : {}),
      ...(!isStandard(prev) ? measureFields(prev) : {}),
      reps: special(prev) ? "" : String(prev.reps),
      weight: String(prev.weight ?? ""),
    },
  ];
}

export const setPresets = [
  [3, 8],
  [3, 10],
  [3, 12],
  [4, 8],
  [5, 5],
] as const;
export function presetFor(value: FormDataEntryValue | null) {
  return setPresets.find(([sets, reps]) => value === sets + "x" + reps) ?? setPresets[1];
}

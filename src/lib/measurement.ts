import { displayKg, type WeightUnit } from "./units";
export const modes = [
  "standard",
  "per_hand",
  "combined",
  "sides",
  "assisted",
  "added",
  "time",
  "distance",
] as const;
export type Mode = (typeof modes)[number];
export type Measurement = {
  measurement?: Mode | null;
  elapsed_s?: number | null;
  distance_m?: number | null;
  left_reps?: number | null;
  right_reps?: number | null;
};
export type Measured = Measurement & {
  weight: number | null;
  reps: number | null;
  unilateral?: boolean | null;
};
export const labels = {
  nl: [
    "Gewicht en reps",
    "Per hand",
    "Beide handen samen",
    "Links en rechts",
    "Hulpgewicht",
    "Extra gewicht",
    "Tijd",
    "Afstand",
  ],
  en: [
    "Weight and reps",
    "Per hand",
    "Both hands combined",
    "Left and right",
    "Assisted",
    "Added weight",
    "Time",
    "Distance",
  ],
};
export function labelFor(mode: Mode, en: boolean) {
  return labels[en ? "en" : "nl"][modes.indexOf(mode)];
}
export const isStandard = (s: Measurement) => !s.measurement || s.measurement === "standard";
export const timed = (s: Measurement) => s.measurement === "time" || s.measurement === "distance";
export const special = (s: Measurement) => timed(s) || s.measurement === "sides";
export function measureFields(s?: Measurement): Measurement {
  return {
    measurement: s?.measurement ?? "standard",
    elapsed_s: timed(s ?? {}) ? (s?.elapsed_s ?? null) : null,
    distance_m: s?.measurement === "distance" ? (s.distance_m ?? null) : null,
    left_reps: s?.measurement === "sides" ? (s.left_reps ?? null) : null,
    right_reps: s?.measurement === "sides" ? (s.right_reps ?? null) : null,
  };
}
export function sideTotal(s: Measurement) {
  return s.left_reps == null || s.right_reps == null ? null : s.left_reps + s.right_reps;
}
export function repCount(s: Measured) {
  if (timed(s)) return 0;
  if (s.measurement === "sides") return sideTotal(s) ?? 0;
  return (s.reps ?? 0) * (isStandard(s) && s.unilateral ? 2 : 1);
}
export function effectiveLoad(s: Measured) {
  if (s.measurement === "assisted" || timed(s)) return 0;
  return (s.weight ?? 0) * (s.measurement === "per_hand" ? 2 : 1);
}
export function loadVolume(s: Measured) {
  return effectiveLoad(s) * repCount(s);
}
const natural = (x: number | null | undefined, min = 1) =>
  typeof x === "number" && Number.isInteger(x) && x >= min && x <= 1000000;
export function validMeasurement(s: Measured) {
  const mode = s.measurement ?? "standard";
  if (!modes.includes(mode) || (!isStandard(s) && s.unilateral)) return false;
  if (mode !== "sides" && (s.left_reps != null || s.right_reps != null)) return false;
  if (mode !== "distance" && s.distance_m != null) return false;
  if (timed(s))
    return (
      s.weight == null &&
      s.reps == null &&
      (mode === "time"
        ? natural(s.elapsed_s)
        : natural(s.distance_m) && (s.elapsed_s == null || natural(s.elapsed_s)))
    );
  if (s.elapsed_s != null) return false;
  if (mode === "sides")
    return (
      natural(s.left_reps, 0) &&
      natural(s.right_reps, 0) &&
      sideTotal(s) === s.reps &&
      (s.reps ?? 0) > 0
    );
  return (
    (isStandard(s) || (s.weight ?? 0) > 0) &&
    Number.isInteger(s.reps) &&
    (s.reps ?? 0) > 0 &&
    (s.reps ?? 0) <= 2147483647
  );
}
export function describeSet(s: Measured, unit: WeightUnit, en: boolean) {
  const m = s.measurement ?? "standard";
  const w =
    s.weight == null
      ? "—"
      : displayKg(s.weight, unit, 3).toLocaleString(en ? "en-GB" : "nl-BE", {
          maximumFractionDigits: 3,
        }) +
        " " +
        unit;
  const reps = (s.reps ?? "—") + " reps";
  if (m === "time") return (s.elapsed_s ?? "—") + " s";
  if (m === "distance")
    return (s.distance_m ?? "—") + " m" + (s.elapsed_s ? " · " + s.elapsed_s + " s" : "");
  if (m === "sides")
    return (
      (s.weight ? w + " · " : "") + "L " + (s.left_reps ?? "—") + " / R " + (s.right_reps ?? "—")
    );
  if (m === "assisted") return w + (en ? " assistance" : " hulp") + " × " + reps;
  if (m === "added") return "+" + w + " × " + reps;
  if (m === "per_hand") return w + " per hand" + " × " + reps;
  if (m === "combined") return w + (en ? " combined" : " samen") + " × " + reps;
  return (
    (s.weight ? w + " × " : "") + reps + (s.unilateral ? (en ? " per side" : " per kant") : "")
  );
}

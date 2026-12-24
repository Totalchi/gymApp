export type WeightUnit = "kg" | "lb";
export function unitLabel(unit: unknown): WeightUnit {
  return unit === "lb" ? "lb" : "kg";
}
const factor = 0.45359237;
export function toKg(value: number | null, unit: WeightUnit) {
  return value == null ? null : unit === "kg" ? value : Number((value * factor).toFixed(12));
}
export function displayKg(value: number, unit: WeightUnit, precision = 3) {
  return Number((unit === "lb" ? value / factor : value).toFixed(precision));
}
export function fromKg(value: number | null, unit: WeightUnit) {
  return value == null ? null : displayKg(value, unit);
}
// Keep the exact original for a rounded value when the user changes only the reps.
export function storedWeight(value: number | null, unit: WeightUnit, original?: number | null) {
  return original != null && fromKg(original, unit) === value ? original : toKg(value, unit);
}
export function weightRow<T extends { weight: number | null }>(row: T, unit: WeightUnit) {
  return { ...row, weight: fromKg(row.weight, unit) };
}

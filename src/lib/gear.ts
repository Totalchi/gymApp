import type { Exercise } from "./types";
export const equipment = [
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "body only",
  "kettlebells",
  "bands",
  "medicine ball",
  "exercise ball",
  "e-z curl bar",
  "foam roll",
  "other",
];
export type Place = "gym" | "home";
export type Gear = { place: Place; home: string[]; gym: string[] };
export const initialGear: Gear = {
  place: "gym",
  gym: [],
  home: ["dumbbell", "body only", "bands"],
};
export function readGear(value: string | null): Gear {
  try {
    const data = JSON.parse(value ?? "null");
    if (
      data &&
      (data.place === "gym" || data.place === "home") &&
      Array.isArray(data.gym) &&
      Array.isArray(data.home)
    )
      return {
        place: data.place,
        gym: equipment.filter((g) => data.gym.includes(g)),
        home: equipment.filter((g) => data.home.includes(g)),
      };
  } catch {}
  return initialGear;
}
type Choice = Pick<
  Exercise,
  "id" | "name" | "primary_muscles" | "equipment" | "force" | "mechanic" | "category"
>;
const movement = (s: string) =>
  s
    .toLowerCase()
    .match(
      /\b(press|flye?s?|pull[- ]?ups?|pull[- ]?down|rows?|deadlift|squat|lunge|curl|raise|extension|push[- ]?up|dips?|thrust|plank|crunch|shrug)\b/,
    )?.[0]
    .replace(/[ -]/g, "")
    .replace(/s$/, "");
export function alternatives<T extends Choice>(catalog: T[], id: string, available: string[]) {
  const source = catalog.find((e) => e.id === id);
  if (!source) return [];
  const pattern = movement(source.name);
  return catalog
    .filter(
      (ex) =>
        ex.id !== source.id &&
        (!available.length || available.includes(ex.equipment ?? "")) &&
        ex.primary_muscles.some((m) => source.primary_muscles.includes(m)) &&
        (!ex.force || !source.force || source.force === ex.force) &&
        (!ex.category || !source.category || ex.category === source.category),
    )
    .map((ex) => ({
      ex,
      score:
        (pattern && movement(ex.name) === pattern ? 10 : 0) +
        (ex.equipment !== source.equipment ? 4 : 0) +
        (source.mechanic && source.mechanic === ex.mechanic ? 2 : 0) +
        (ex.primary_muscles[0] === source.primary_muscles[0] ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name))
    .slice(0, 3)
    .map((s) => s.ex);
}

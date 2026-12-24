import { calcPlates, type Inventory } from "./plates";
import { extraSet, type SetRow } from "./setEntry";

export function swapRows(rows: SetRow[]) {
  const kept = rows.filter((s) => s.completed);
  const remaining = rows
    .filter((s) => !s.completed)
    .map((s) => ({
      ...extraSet([]),
      setType: s.setType === "warmup" ? ("warmup" as const) : ("normal" as const),
    }));
  return { kept, remaining: remaining.length ? remaining : [extraSet([])] };
}
export type ApplyField = "weight" | "reps" | "both";
export function copyForward(rows: SetRow[], index: number, field: ApplyField) {
  const src = rows[index];
  if (!src || src.setType !== "normal") return rows;
  return rows.map((s, i) =>
    i <= index ||
    s.completed ||
    s.setType !== "normal" ||
    (s.measurement ?? "standard") !== (src.measurement ?? "standard")
      ? s
      : {
          ...s,
          weight: field === "reps" ? s.weight : src.weight,
          reps: field === "weight" ? s.reps : src.reps,
          rir: "",
        },
  );
}

export function warmups(weight: number, step: number, percentages: string, inventory?: Inventory) {
  const ratios = percentages
    .trim()
    .split(/[ ,;/]+/)
    .map(Number);
  if (
    !Number.isFinite(weight) ||
    weight <= 0 ||
    !Number.isFinite(step) ||
    step <= 0 ||
    ratios.length > 6 ||
    ratios.some((n, i) => !(n > 0 && n < 100) || (i > 0 && n <= ratios[i - 1]))
  )
    return [];
  const weights = [
    ...new Set(
      ratios.map((n) => {
        const requested = (weight * n) / 100;
        if (!inventory) return Math.round(Math.round(requested / step) * step * 100) / 100;
        if (requested < inventory.bar || requested > 10000) return 0;
        return calcPlates(requested, inventory.bar, inventory.plates, inventory.limits).achievable;
      }),
    ),
  ].filter((w) => w > 0 && w < weight);
  return weights.map((w) => ({ ...extraSet([]), weight: String(w), setType: "warmup" as const }));
}
export function elapsedSeconds(start: number, paused: number, at: number | null, now: number) {
  return Math.max(0, Math.floor(((at ?? now) - start - paused) / 1000));
}

// A time budget applies to remaining work. Keep whole exercises and whole
// supersets, even when a priority exercise exceeds the time available.
export type TimeBlock = {
  exerciseId: string;
  name: string;
  superset?: number | null;
  restSeconds: number | null;
  sets: { completed: boolean }[];
};
export function timePlan(groups: TimeBlock[], minutes: number, priority: string[], rest: number) {
  const units = new Map<string, number[]>();
  groups.forEach((g, i) => {
    const key = g.superset == null ? "single" + i : "pair" + g.superset;
    units.set(key, [...(units.get(key) ?? []), i]);
  });
  const kept = new Set<number>();
  let seconds = 0;
  const blocks = Array.from(units.values()).map((ids) => {
    const required = ids.some(
      (i) => groups[i].sets.some((s) => s.completed) || priority.includes(groups[i].exerciseId),
    );
    const work = ids.map((i) => groups[i].sets.filter((s) => !s.completed).length);
    const rounds = Math.max(...work);
    const pause = Math.max(...ids.map((i) => groups[i].restSeconds ?? rest));
    const cost = rounds ? 60 + work.reduce((sum, n) => sum + 45 * n, 0) + pause * (rounds - 1) : 0;
    return { ids, required, cost };
  });
  for (const b of blocks.sort((a, b) => Number(b.required) - Number(a.required))) {
    if (b.required || seconds + b.cost <= minutes * 60 || !kept.size) {
      b.ids.forEach((i) => kept.add(i));
      seconds += b.cost;
    }
  }
  if (!groups.some((g, i) => kept.has(i) && g.sets.some((s) => !s.completed))) {
    const next = blocks.find((b) => b.ids.some((i) => groups[i].sets.some((s) => !s.completed)));
    if (next) {
      next.ids.forEach((i) => kept.add(i));
      seconds += next.cost;
    }
  }
  return { kept, minutes: Math.ceil(seconds / 60) };
}

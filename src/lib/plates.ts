export const DEFAULT_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
export const LB_PLATES = [45, 35, 25, 10, 5, 2.5];
export interface PlateResult {
  perSide: { plate: number; count: number }[];
  leftover: number;
  achievable: number;
}

// Find the fewest plates at the heaviest achievable total no higher than
// the request. Greedy selection fails with e.g. only 20s and 15s available.
// The UI supplies plate sizes in quarter units, and optional limits on the available pairs.
export function calcPlates(
  total: number,
  bar = 20,
  plates: number[] = DEFAULT_PLATES,
  limits: Record<number, number> = {},
): PlateResult {
  if (!Number.isFinite(total) || total > 10000 || !Number.isFinite(bar) || bar < 0 || total < bar)
    return { perSide: [], leftover: 0, achievable: bar };
  const choices = [...new Set(plates)]
    .filter((p) => p > 0 && Number.isInteger(p * 4))
    .sort((a, b) => b - a);
  const target = Math.floor((total - bar) * 2);
  const count = new Array<number>(target + 1).fill(Infinity);
  type PickNode = { plate: number; n: number; prev?: PickNode };
  const take = new Array<PickNode | undefined>(target + 1);
  count[0] = 0;
  // Split each inventory into binary bundles and use each bundle at most once.
  for (const plate of choices) {
    const capacity = Math.floor(target / (plate * 4));
    let left = Math.min(capacity, Math.max(0, Math.floor(limits[plate] ?? capacity)));
    for (let k = 1; left > 0; k *= 2) {
      const n = Math.min(left, k),
        cost = n * plate * 4;
      for (let i = target; i >= cost; i--) {
        if (count[i - cost] + n < count[i]) {
          count[i] = count[i - cost] + n;
          take[i] = { plate, n, prev: take[i - cost] };
        }
      }
      left -= n;
    }
  }
  let best = target;
  while (best > 0 && !take[best]) best--;
  const used = new Map<number, number>();
  for (let pick = take[best]; pick; pick = pick.prev)
    used.set(pick.plate, (used.get(pick.plate) ?? 0) + pick.n);
  const achievable = bar + best / 2;
  return {
    perSide: [...used].sort((a, b) => b[0] - a[0]).map(([plate, count]) => ({ plate, count })),
    leftover: (total - achievable) / 2,
    achievable,
  };
}

export type Inventory = { bar: number; plates: number[]; limits: Record<number, number> };
export function inventoryFor(unit: "kg" | "lb", raw: string | null): Inventory {
  const all = unit === "kg" ? DEFAULT_PLATES : LB_PLATES;
  const bars = unit === "kg" ? [20, 15, 10, 7, 0] : [45, 35, 25, 15, 0];
  const fallback = { bar: bars[0], plates: all, limits: {} };
  try {
    const input = JSON.parse(raw ?? "null");
    if (!bars.includes(input?.bar) || !Array.isArray(input?.plates)) return fallback;
    const plates = all.filter((p) => input.plates.includes(p));
    if (!plates.length) return fallback;
    const limits: Record<number, number> = {};
    for (const p of all) {
      const n = input.limits?.[p];
      if (Number.isInteger(n) && n >= 0 && n <= 20) limits[p] = n;
    }
    return { bar: input.bar, plates, limits };
  } catch {
    return fallback;
  }
}
export function readInventory(unit: "kg" | "lb", place: "gym" | "home", account: string) {
  try {
    return inventoryFor(
      unit,
      localStorage.getItem("gymapp-plates-" + unit + ":" + place + ":" + account) ??
        (place === "gym" ? localStorage.getItem("gymapp-plates-" + unit) : null),
    );
  } catch {
    return inventoryFor(unit, null);
  }
}

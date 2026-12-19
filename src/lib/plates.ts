export const DEFAULT_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
export const LB_PLATES = [45, 35, 25, 10, 5, 2.5];
export interface PlateResult {
  perSide: { plate: number; count: number }[];
  leftover: number;
  achievable: number;
}

// Find the fewest plates at the heaviest achievable total no higher than
// the request. Greedy selection fails with e.g. only 20s and 15s available.
// The UI supplies plate sizes in quarter units, with unlimited pairs.
export function calcPlates(
  total: number,
  bar = 20,
  plates: number[] = DEFAULT_PLATES,
): PlateResult {
  if (!Number.isFinite(total) || total > 10000 || !Number.isFinite(bar) || bar < 0 || total < bar)
    return { perSide: [], leftover: 0, achievable: bar };
  const choices = [...new Set(plates)]
    .filter((p) => p > 0 && Number.isInteger(p * 4))
    .sort((a, b) => b - a);
  const target = Math.floor((total - bar) * 2);
  const count = new Array<number>(target + 1).fill(Infinity);
  const take = new Array<number>(target + 1).fill(0);
  count[0] = 0;
  for (let n = 1; n <= target; n++) {
    for (const plate of choices) {
      const remaining = n - plate * 4;
      if (remaining >= 0 && count[remaining] + 1 < count[n]) {
        count[n] = count[remaining] + 1;
        take[n] = plate;
      }
    }
  }
  let best = target;
  while (best > 0 && !take[best]) best--;
  const used = new Map<number, number>();
  for (let n = best; n > 0; n -= take[n] * 4) used.set(take[n], (used.get(take[n]) ?? 0) + 1);
  const achievable = bar + best / 2;
  return {
    perSide: [...used].map(([plate, count]) => ({ plate, count })),
    leftover: (total - achievable) / 2,
    achievable,
  };
}

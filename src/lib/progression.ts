export interface PrevWorkingSet {
  weight: number | null;
  reps: number | null;
}

export interface ProgressionTarget {
  repLow: number | null;
  repHigh: number | null;
}

export interface ProgressionSuggestion {
  kind: "up" | "hold";
  /** Voorgesteld werkgewicht voor de volgende sessie. */
  weight: number;
  /** Toename t.o.v. vorige keer (0 bij 'hold'). */
  delta: number;
}

// Flat sets require the full plan at one weight. Top-set mode checks only
// the heaviest efforts. Never round a user-selected quarter step to a half.
export function suggestProgression(
  prev: PrevWorkingSet[],
  target: ProgressionTarget,
  step = 2.5,
  mode: "all" | "top" = "all",
  planned = 1,
): ProgressionSuggestion | null {
  const working = prev.filter(
    (s): s is { weight: number; reps: number } =>
      s.weight != null && s.weight > 0 && s.reps != null && s.reps > 0,
  );
  if (!working.length || !(step > 0) || !Number.isFinite(step)) return null;
  const weight = Math.max(...working.map((s) => s.weight));
  const reps = target.repHigh ?? target.repLow;
  const selected = mode === "top" ? working.filter((s) => s.weight === weight) : working;
  const met = mode === "top" || (working.length === prev.length && working.length >= planned);
  if (met && reps && selected.every((s) => s.weight === weight && s.reps >= reps))
    return { kind: "up", weight: Math.round((weight + step) * 1000) / 1000, delta: step };
  return { kind: "hold", weight, delta: 0 };
}

export const gymZone = "Europe/Brussels";
const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: gymZone });

export function gymDay(date: string | Date) {
  return formatter.format(new Date(date));
}

// Shift civil dates, not instants. A local day can be 23 or 25 hours long.
export function shiftDay(day: string, delta: number) {
  const d = new Date(day);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function trainingWeek(today: string) {
  const index = (new Date(today).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDay(today, i - index));
}

export function trainingStreak(days: Set<string>, today: string) {
  let day = days.has(today) ? today : shiftDay(today, -1);
  let count = 0;
  while (days.has(day)) {
    count++;
    day = shiftDay(day, -1);
  }
  return count;
}

type SetValues = {
  weight: number | null;
  reps: number | null;
  unilateral?: boolean | null;
  completed?: boolean;
  rir?: number | null;
};

export function volumeOf(sets: SetValues[]) {
  return sets.reduce(
    (sum, s) =>
      s.completed === false ? sum : sum + (s.weight ?? 0) * (s.reps ?? 0) * (s.unilateral ? 2 : 1),
    0,
  );
}

export function validPerformedSet(s: SetValues) {
  return (
    Number.isInteger(s.reps) &&
    (s.reps ?? 0) > 0 &&
    [s.weight, s.rir].every((v) => v == null || (Number.isFinite(v) && v >= 0))
  );
}

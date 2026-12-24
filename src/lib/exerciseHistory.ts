import { loadVolume, timed, type Measured } from "./measurement";

export type HistorySet = Measured & {
  rir: number | null;
  set_type: string;
  set_number: number;
  position: number;
  session: { id: string; performed_at: string } | null;
};
export type SessionSets = {
  id: string;
  performedAt: string;
  volume: number;
  sets: { label: string; row: HistorySet }[];
};

const LETTERS: Record<string, string> = { warmup: "W", drop: "D", failure: "F" };

// Every logged set per workout, newest workout first, in the order performed.
// Warmups are shown but, as everywhere else, do not count toward working volume.
export function setsBySession(rows: HistorySet[]): SessionSets[] {
  const bySession = new Map<string, HistorySet[]>();
  for (const row of rows) {
    if (!row.session || !(timed(row) ? row.elapsed_s || row.distance_m : row.reps)) continue;
    const list = bySession.get(row.session.id);
    if (list) list.push(row);
    else bySession.set(row.session.id, [row]);
  }
  return [...bySession.entries()]
    .map(([id, list]) => {
      let working = 0;
      list.sort((a, b) => a.position - b.position || a.set_number - b.set_number);
      return {
        id,
        performedAt: list[0].session!.performed_at,
        volume: list.reduce((n, s) => n + (s.set_type === "warmup" ? 0 : loadVolume(s)), 0),
        sets: list.map((row) => {
          if (row.set_type !== "warmup") working++;
          return { label: LETTERS[row.set_type] ?? String(working), row };
        }),
      };
    })
    .sort((a, b) => b.performedAt.localeCompare(a.performedAt));
}

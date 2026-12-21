import Link from "next/link";
import { displayKg, type WeightUnit } from "@/lib/units";

export type Summary = {
  sessions: number;
  days: number;
  duration: number;
  sets: number;
  reps: number;
  volume: number;
  distance: number;
  timer: number;
  moves: { exercise_id: string; name: string; sets: number; sessions: number }[];
};
export function TrainingSummary({
  data,
  en,
  unit,
}: {
  data: Summary;
  en: boolean;
  unit: WeightUnit;
}) {
  const num = (n: number) => n.toLocaleString(en ? "en-US" : "nl-BE", { maximumFractionDigits: 2 });
  const time = (s: number) =>
    s < 60
      ? s + " s"
      : s < 3600
        ? Math.floor(s / 60) + " min"
        : Math.floor(s / 3600) + (en ? " h " : " u ") + Math.floor((s / 60) % 60) + " min";
  const stats = [
    [en ? "Workouts" : "Trainingen", num(data.sessions)],
    [en ? "Active days" : "Trainingsdagen", num(data.days)],
    [en ? "Logged time" : "Gelogde tijd", data.duration ? time(data.duration) : "—"],
    [en ? "Work sets" : "Werksets", num(data.sets)],
    [en ? "Repetitions" : "Herhalingen", num(data.reps)],
    [en ? "Work volume" : "Werkvolume", num(Math.round(displayKg(data.volume, unit))) + " " + unit],
    ...(data.distance
      ? [
          [
            en ? "Distance" : "Afstand",
            data.distance < 1000 ? num(data.distance) + " m" : num(data.distance / 1000) + " km",
          ],
        ]
      : []),
    ...(data.timer ? [[en ? "Timed sets" : "Tijd in sets", time(data.timer)]] : []),
  ];
  if (!data.sessions)
    return (
      <p className="text-sm text-muted">
        {en
          ? "No completed workouts in this period."
          : "Geen afgeronde trainingen in deze periode."}
      </p>
    );
  return (
    <>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-surface2 p-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-bold text-lg tabular-nums mt-1 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {!!data.moves.length && (
        <>
          <h3 className="font-semibold mt-5 mb-2">{en ? "Most work sets" : "Meeste werksets"}</h3>
          <ol>
            {data.moves.map((m) => (
              <li key={m.exercise_id}>
                <Link
                  href={"/exercises/" + encodeURIComponent(m.exercise_id)}
                  className="block py-2 hover:text-primary"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="break-words min-w-0 font-medium">{m.name}</span>
                    <span className="shrink-0 tabular-nums text-primary font-bold">
                      {num(m.sets)} {m.sets === 1 ? "set" : "sets"} →
                    </span>
                  </div>
                  <div className="mt-1 mb-1.5 h-1 rounded-full bg-surface2 overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: (100 * m.sets) / data.moves[0].sets + "%" }}
                    />
                  </div>
                  <div className="text-xs text-muted">
                    {m.sessions} {en ? "workout" : "training"}
                    {m.sessions === 1 ? "" : en ? "s" : "en"}
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="mt-3 text-xs text-muted">
        {en
          ? "Completed workouts only. Set totals exclude warm-ups. Assistance and timed sets add no weight volume."
          : "Alleen afgeronde trainingen. Opwarmsets tellen hier niet mee. Het werkvolume telt alleen verplaatst gewicht, zonder sets met ondersteuning of tijd."}
      </p>
    </>
  );
}

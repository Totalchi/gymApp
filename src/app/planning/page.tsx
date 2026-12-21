import Link from "next/link";
import { Header } from "@/components/Header";
import { getT, getUnit } from "@/lib/serverLang";
import { allPages } from "@/lib/pages";
import { shiftDay } from "@/lib/training";
import { compareWeeks, type WeekSet } from "@/lib/week";
import { displayKg } from "@/lib/units";
import { schedule } from "./data";
import { Planner } from "./Planner";

export default async function Planning({
  searchParams,
}: {
  searchParams: Promise<{ span?: string }>;
}) {
  const span = (await searchParams).span === "28" ? 28 : 7;
  const [{ db, user, plans, saved, visits, today }, { lang }, unit] = await Promise.all([
    schedule(),
    getT(),
    getUnit(),
  ]);
  const en = lang === "en",
    loc = en ? "en-GB" : "nl-BE";
  const rows = await allPages((from, to) =>
    db
      .from("workout_sets")
      .select(
        "exercise_id,exercise_name,reps,weight,completed,set_type,unilateral,measurement,left_reps,right_reps,elapsed_s,distance_m,session:workout_sessions!inner(id,day_name,performed_at,user_id,completed_at)",
      )
      .eq("session.user_id", user.id)
      .not("session.completed_at", "is", null)
      .gte("session.performed_at", shiftDay(today, -2 * span) + "T00:00:00Z")
      .eq("completed", true)
      .order("id")
      .range(from, to),
  );
  const { current, prior, gain } = compareWeeks(rows as unknown as WeekSet[], today, span);
  const date = (s: string) =>
    new Date(s).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "UTC" });
  const weight = (n: number | null) =>
    n == null ? "—" : displayKg(n, unit, 2).toLocaleString(loc) + " " + unit;
  const weekly = compareWeeks(rows as unknown as WeekSet[], today, 7);
  const last = [...weekly.current.sessions][0];
  const diff = current.days - prior.days;
  const number = (n: number) => n.toLocaleString(loc);
  const periods = [prior, current];
  const metrics = [
    [en ? "Training days" : "Trainingsdagen", ...periods.map((p) => number(p.days))],
    [en ? "Working sets" : "Werksets", ...periods.map((p) => number(p.sets))],
    ["Reps", ...periods.map((p) => number(p.reps))],
    [en ? "Avg. per loaded rep" : "Gem. per belaste rep", ...periods.map((p) => weight(p.weight))],
    [en ? "Work volume" : "Werkvolume", ...periods.map((p) => (p.loaded ? weight(p.volume) : "—"))],
  ];
  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary"
        >
          ← {en ? "Today" : "Vandaag"}
        </Link>
        <Planner key={user.id + today} plans={plans} saved={saved} visits={visits} today={today} />
        <section className="rounded-2xl border border-line p-4 text-sm">
          <h2 className="mb-2 text-lg font-bold">
            {en ? "Last seven days" : "Afgelopen zeven dagen"}
          </h2>
          {weekly.gain ? (
            <p className="mb-2">
              <strong className="break-words">
                {weekly.gain.name} · {weight(weekly.gain.weight)}
              </strong>
              <br />
              <Link
                className="inline-flex min-h-11 items-center text-primary underline"
                href={"/workout/" + weekly.gain.before + "/done"}
              >
                {weekly.gain.from} reps
              </Link>{" "}
              →{" "}
              <Link
                className="inline-flex min-h-11 items-center text-primary underline"
                href={"/workout/" + weekly.gain.id + "/done"}
              >
                {weekly.gain.to} reps
              </Link>
            </p>
          ) : last ? (
            <Link
              href={"/workout/" + last[0] + "/done"}
              className="mb-2 inline-block break-words text-primary"
            >
              {en ? "Latest workout" : "Laatste training"} · {last[1].name} · {last[1].sets}{" "}
              {en ? "working sets" : "werksets"} →{" "}
            </Link>
          ) : (
            <p>{en ? "No working sets logged yet." : "Nog geen werksets gelogd."}</p>
          )}
          <p className="text-muted">
            {weekly.current.loaded === 0 && weekly.current.reps > 0
              ? en
                ? "No positive load logged. Check if these were all bodyweight exercises."
                : "Geen gewicht gelogd. Controleer of dit allemaal oefeningen met lichaamsgewicht waren."
              : weekly.gain
                ? en
                  ? "Compare the same exercise at the same weight again next time."
                  : "Vergelijk bij je volgende training opnieuw dezelfde oefening met hetzelfde gewicht."
                : weekly.prior.sets === 0
                  ? en
                    ? "The first week sets your baseline."
                    : "De eerste week vormt je startpunt."
                  : en
                    ? "Repeat the same exercise with the same load for a direct rep comparison."
                    : "Met dezelfde oefening en hetzelfde gewicht kun je herhalingen rechtstreeks vergelijken."}
          </p>
        </section>
        <section className="card-flat space-y-4 p-4 scroll-mt-20" id="compare">
          <h2 className="text-2xl font-bold">{en ? "What changed?" : "Wat is er veranderd?"}</h2>
          <div className="grid grid-cols-2 gap-2">
            {[7, 28].map((n) => (
              <Link
                className="grid min-h-11 place-items-center rounded-xl bg-surface2 text-sm font-semibold aria-current:bg-primary aria-current:text-primary-fg"
                key={n}
                aria-current={span === n ? "page" : undefined}
                href={"/planning?span=" + n + "#compare"}
              >
                {n} {en ? "days" : "dagen"}
              </Link>
            ))}
          </div>
          <p className="text-sm leading-relaxed">
            {!current.sets || !prior.sets
              ? en
                ? "Log working sets in both periods to compare them."
                : "Voor een vergelijking heb je in beide periodes werksets nodig."
              : (en ? "You trained " : "Je trainde ") +
                (diff === 0
                  ? en
                    ? "on as many days"
                    : "evenveel dagen"
                  : Math.abs(diff) +
                    (en
                      ? Math.abs(diff) === 1
                        ? " day "
                        : " days "
                      : Math.abs(diff) === 1
                        ? " dag "
                        : " dagen ") +
                    (diff > 0 ? (en ? "more" : "meer") : en ? "less" : "minder")) +
                (en ? ", averaging " : ", met gemiddeld ") +
                number(Math.round((10 * current.sets) / current.days) / 10) +
                (en
                  ? " working sets per day, previously "
                  : " werksets per trainingsdag, eerder ") +
                number(Math.round((10 * prior.sets) / prior.days) / 10) +
                "."}
          </p>
          {span !== 7 && gain && (
            <div className="rounded-xl bg-success/10 p-3 text-sm">
              <strong className="break-words">
                {gain.name} · {weight(gain.weight)}
              </strong>
              <div className="mt-1 flex items-center gap-3 text-success">
                <Link className="py-2 underline" href={"/workout/" + gain.before + "/done"}>
                  {gain.from} reps
                </Link>
                →{" "}
                <Link className="py-2 underline" href={"/workout/" + gain.id + "/done"}>
                  {gain.to} reps
                </Link>
              </div>
            </div>
          )}
          <table className="w-full table-fixed text-right text-sm tabular-nums">
            <thead>
              <tr className="text-xs text-muted">
                <th className="w-2/5 text-left">{en ? "Period" : "Periode"}</th>
                {periods.map((p, i) => (
                  <th key={p.start}>
                    <a href={"#period" + i} className="block py-2 text-primary">
                      {i ? (en ? "Now" : "Nu") : en ? "Before" : "Eerder"}
                      <br />
                      {date(p.start)} –<br />
                      {date(p.end)}
                    </a>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.map(([label, a, b]) => (
                <tr key={label} className="border-t border-line">
                  <th className="py-3 text-left font-medium">{label}</th>
                  <td className="break-words text-muted">
                    <a href="#period0">{a}</a>
                  </td>
                  <td className="break-words font-bold">
                    <a href="#period1">{b}</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs leading-relaxed text-muted">
            {en
              ? "Only finished sessions with working sets. Both sides count for unilateral reps. Unweighted reps do not contribute to average load or volume. A dash means no positive weight was recorded."
              : "Alleen afgeronde trainingen met werksets. Bij eenzijdige oefeningen tellen beide kanten mee. Reps zonder gewicht tellen niet mee voor het gemiddelde gewicht of het volume. Een streepje betekent dat er geen positief gewicht geregistreerd is."}
          </p>
          {periods.map((p, i) => (
            <div id={"period" + i} key={p.start} className="scroll-mt-20">
              <h3 className="text-sm font-bold">
                {date(p.start)} – {date(p.end)}
              </h3>
              {!p.sets && (
                <p className="text-sm text-muted">{en ? "No working sets" : "Geen werksets"}</p>
              )}
              {[...p.sessions].map(([id, s]) => (
                <Link
                  key={id}
                  href={"/workout/" + id + "/done"}
                  className="block border-b border-line py-3 text-sm"
                >
                  <span className="block break-words font-semibold text-primary">
                    {date(s.date)} · {s.name} →
                  </span>
                  <span className="text-xs text-muted">
                    {s.sets} sets · {s.reps} reps {s.volume > 0 ? "· " + weight(s.volume) : ""}
                  </span>
                </Link>
              ))}
            </div>
          ))}
        </section>
      </main>
    </>
  );
}

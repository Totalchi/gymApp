"use client";
import Link from "next/link";

import { Activity, ChevronDown, ArrowUpRight, Equal, TrendingUp, Repeat2 } from "lucide-react";
import { useUnit } from "./UnitProvider";
import { useLang } from "./LangProvider";
import { pattern, reference, type Lift, type Result } from "@/lib/insights";

export function TrainingCoach({
  lifts,
  initial: id,
  onSelect: select,
}: {
  lifts: Lift[];
  initial?: string;
  onSelect: (id: string) => void;
}) {
  const en = useLang() === "en";
  const unit = useUnit();

  const locale = en ? "en-GB" : "nl-BE";
  const chosen = lifts.find((l) => l.id === id) ?? lifts[0];
  if (!chosen)
    return (
      <div className="card-flat p-6">
        <h2 className="mb-2 text-lg font-bold">
          {en ? "Start with one working set" : "Begin met één werkset"}
        </h2>
        <p className="mb-4 text-muted">
          {en
            ? "No completed work sets in this period. Try a longer period or finish a workout."
            : "Geen afgeronde werksets in deze periode. Kies een langere periode of rond een training af."}
        </p>
        <Link className="btn-primary" href="/dashboard">
          {en ? "Go to today" : "Naar vandaag"}
        </Link>
      </div>
    );
  const { history } = chosen;
  const [now, prev] = history;
  const type = pattern(history);
  const normal = reference(history);
  const date = (s: Result) =>
    new Date(s.date).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "2-digit",
      timeZone: "Europe/Brussels",
    });
  const fmt = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 2 });
  const load = (s: Result) =>
    s.weight ? fmt(s.weight) + " " + unit : en ? "No load logged" : "Zonder gewicht";
  const best = (s: Result) =>
    s.weight ? fmt(s.weight) + " " + unit + " × " + s.reps : s.reps + " reps";
  const sameSets = history.slice(0, 3).every((s) => s.sets === now.sets);
  const titles = {
    first: en ? "Your baseline" : "Je startpunt",
    same: en ? "Same best set" : "Zelfde beste set",
    steady: en ? "Three matching top sets" : "Drie keer dezelfde topset",
    more: en ? "More reps" : "Meer herhalingen",
    fewer: en ? "Fewer reps" : "Minder herhalingen",
    heavier: en ? "Heavier lift" : "Meer gewicht",
    different: en ? "Different load" : "Ander gewicht",
  };
  function feedback() {
    if (type === "first")
      return en
        ? "This is your first session in this period. Repeat the exercise to compare results."
        : "Dit is je eerste meting binnen deze periode. Na je volgende training met deze oefening kun je vergelijken.";
    if (type === "steady" || type === "same") {
      if (sameSets && prev.totalReps !== now.totalReps) {
        return en
          ? "Your top set matched. Total reps across all sets changed from " +
              prev.totalReps +
              " to " +
              now.totalReps +
              ". Check each set before changing your plan."
          : "Je topset bleef gelijk. Over alle sets samen ging je van " +
              prev.totalReps +
              " naar " +
              now.totalReps +
              " herhalingen. Bekijk ook de andere sets voor je je schema aanpast.";
      }
      return en
        ? "Check your rep target. If you have room in that range and your form stays consistent, try one extra rep on one set."
        : "Kijk naar je beoogde aantal herhalingen. Heb je nog ruimte binnen dat bereik en blijft je techniek goed, probeer dan één herhaling extra op één set.";
    }
    if (type === "heavier")
      return en
        ? "You lifted " +
            fmt(now.weight - prev.weight) +
            " " +
            unit +
            " more with at least as many reps. Check whether you can repeat it with the same technique."
        : "Je gebruikte " +
            fmt(now.weight - prev.weight) +
            " " +
            unit +
            " meer voor minstens evenveel herhalingen. Kijk of je deze prestatie met dezelfde techniek kunt herhalen.";
    if (type === "different")
      return en
        ? "Your load changed. Compare sessions at the same weight before drawing conclusions."
        : "Je gebruikte een ander gewicht. Vergelijk ook eens twee sessies met hetzelfde gewicht voor je een conclusie trekt.";
    if (type === "more")
      return en
        ? "You went from " +
            prev.reps +
            " to " +
            now.reps +
            " reps. Check whether the other sets also meet your target."
        : "Je ging van " +
            prev.reps +
            " naar " +
            now.reps +
            " herhalingen. Kijk of je ook op de andere sets je doel haalt.";
    return en
      ? "One lower result does not establish a trend. Note your rest time and technique for a fair comparison next time."
      : "Eén lagere score zegt weinig over de trend. Noteer je rusttijd en techniek om de volgende training beter te kunnen vergelijken.";
  }
  const Icon =
    type === "more" || type === "heavier"
      ? TrendingUp
      : type === "steady" || type === "same"
        ? Equal
        : Repeat2;
  const stable = lifts.filter((l) => pattern(l.history) === "steady");
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <section className="card-flat overflow-hidden">
          <div className="bg-gradient-to-br from-primary/15 to-transparent p-4 sm:p-5">
            <label
              className="mb-2 flex items-center gap-2 text-sm font-bold text-primary"
              htmlFor="coach-lift"
            >
              <Activity size={18} />
              {en ? "Training coach" : "Trainingscoach"}
            </label>
            <select
              id="coach-lift"
              className="input font-semibold"
              value={chosen.id}
              onChange={(e) => select(e.target.value)}
            >
              {lifts.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <div aria-live="polite">
              <div className="mb-3 mt-5 flex items-center gap-2">
                <Icon size={24} className="shrink-0 text-primary" />
                <h2 className="text-2xl font-bold leading-tight">{titles[type]}</h2>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[prev, now].map((s, i) => (
                  <div key={i} className="rounded-xl border border-line bg-canvas/60 p-3">
                    <p className="text-xs text-muted">
                      {i ? (en ? "Latest" : "Laatste") : en ? "Previous" : "Vorige"}
                    </p>
                    <p
                      className={"my-1 text-lg font-bold tabular-nums " + (i ? "text-primary" : "")}
                    >
                      {s ? best(s) : "—"}
                    </p>
                    <p className="text-xs text-muted">{s ? date(s) : " "}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-sm leading-relaxed">{feedback()}</p>
            </div>
          </div>
        </section>
        {now.weight > 0 && (
          <section className="card-flat p-4" key={chosen.id}>
            <h3 className="font-semibold">
              {en ? "Your usual reps" : "Je gebruikelijke herhalingen"}
            </h3>
            {normal ? (
              <>
                <p className="my-2 text-sm text-muted">
                  {en
                    ? "Latest best set vs personal estimate"
                    : "Laatste topset en persoonlijke schatting"}
                </p>
                {[
                  [now.reps, en ? "Latest" : "Laatste"],
                  [normal.typical, en ? "Estimate" : "Schatting"],
                ].map(([value, label], i) => (
                  <div key={label} className="flex items-center gap-2 py-1 text-sm">
                    <span className="w-20 text-muted">{label}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface2">
                      <i
                        className={"block h-full rounded-full " + (i ? "bg-faint" : "bg-primary")}
                        style={{
                          width: (100 * Number(value)) / Math.max(now.reps, normal.typical) + "%",
                        }}
                      />
                    </span>
                    <strong className="w-10 text-right tabular-nums">{fmt(Number(value))}</strong>
                  </div>
                ))}
                <details className="mt-2 text-sm">
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-1 text-primary">
                    {en
                      ? "Based on " + normal.samples.length + " similar workouts"
                      : "Gebaseerd op " + normal.samples.length + " vergelijkbare trainingen"}
                    <ChevronDown size={16} />
                  </summary>
                  <p className="mb-2 text-xs leading-relaxed text-muted">
                    {en
                      ? "A local model averages your best reps in the 3–5 closest earlier sessions within 90 days and this period. Top load can differ by up to 5%, top set count by one. This is a comparison, not a target."
                      : "Een lokaal model neemt het gemiddelde van je beste herhalingen in de 3 tot 5 meest vergelijkbare eerdere sessies binnen 90 dagen en deze periode. Het zwaarste gewicht mag tot 5% verschillen en het aantal sets op dat gewicht maximaal één. Dit is een vergelijkingspunt."}
                  </p>
                  {normal.samples.map((s, i) => (
                    <div key={i} className="flex justify-between gap-2 border-t border-line py-2">
                      <span>{date(s)}</span>
                      <strong>{best(s)}</strong>
                      <span>
                        {s.topSets} {s.topSets === 1 ? "set" : "sets"}
                      </span>
                    </div>
                  ))}
                </details>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">
                {en
                  ? "An estimate needs at least three earlier workouts with a similar load and set count within 90 days. Try a longer period."
                  : "Voor een schatting zijn drie eerdere trainingen nodig met vergelijkbaar gewicht en aantal sets binnen 90 dagen. Probeer eventueel een langere periode."}
              </p>
            )}
          </section>
        )}
      </div>
      <div className="min-w-0 space-y-4">
        <section className="card-flat p-4">
          <h3 className="font-bold">{en ? "Recent sessions" : "Recente sessies"}</h3>
          <p className="mb-3 mt-1 text-xs leading-relaxed text-muted">
            {en
              ? "Most reps at your heaviest logged weight in each workout, excluding warm-ups."
              : "Meeste herhalingen op je zwaarste gelogde gewicht per training, zonder opwarmsets."}
          </p>
          {history.slice(0, 5).map((s, i) => (
            <div
              key={i}
              className="flex min-h-11 items-center justify-between gap-2 border-t border-line text-sm"
            >
              <span className="text-muted">{date(s)}</span>
              <span>{load(s)}</span>
              <strong>{s.reps} reps</strong>
            </div>
          ))}
          <Link
            prefetch={false}
            href={"/exercises/" + encodeURIComponent(chosen.id)}
            className="mt-2 flex min-h-11 items-center justify-between text-sm font-semibold text-primary"
          >
            {en ? "Exercise history" : "Oefeningshistoriek"}
            <ArrowUpRight size={18} />
          </Link>
        </section>
        {stable.length > 0 && (
          <section className="card-flat p-4">
            <h3 className="mb-1 font-semibold">
              {en ? "Three matching top sets" : "Drie keer dezelfde topset"}
            </h3>
            <p className="mb-2 text-xs text-muted">
              {en
                ? "The same best result in the last three sessions may be intentional."
                : "Hetzelfde resultaat in de laatste drie sessies kan bij je schema horen."}
            </p>
            {stable.map((l) => (
              <button
                key={l.id}
                aria-pressed={chosen.id === l.id}
                type="button"
                className="flex min-h-12 w-full items-center justify-between gap-2 border-t border-line text-left text-sm aria-pressed:text-primary"
                onClick={() => {
                  select(l.id);
                  document.getElementById("coach-lift")?.focus();
                }}
              >
                <span>{l.name}</span>
                <strong className="shrink-0">{best(l.history[0])}</strong>
              </button>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

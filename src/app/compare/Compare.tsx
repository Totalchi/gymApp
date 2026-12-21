"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  compareRows,
  keyFor,
  metric,
  modeFor,
  type Attempt,
  type Context,
  type Filters,
} from "@/lib/comparison";
import { describeSet, labelFor, type Mode } from "@/lib/measurement";
import { displayKg, type WeightUnit } from "@/lib/units";
import { gymDay } from "@/lib/training";
import { LineChart } from "@/components/LineChart";
const empty = { place: "", station: "", variation: "" };
const keys = Object.keys(empty) as (keyof Filters)[];
export function Compare({
  rows,
  initial,
  selected,
  en,
  unit,
  account,
}: {
  rows: Attempt[];
  initial: Context[];
  selected?: string;
  en: boolean;
  unit: WeightUnit;
  account: string;
}) {
  const names = new Map(rows.map((s) => [s.exercise_id, s.exercise_name]));
  const [first, setFirst] = useState(
    selected && names.has(selected) ? selected : rows[0]?.exercise_id,
  );
  const [second, setSecond] = useState("");
  const [contexts, setContexts] = useState(new Map(initial.map((c) => [keyFor(c), c])));
  const [filters, setFilters] = useState(empty),
    [pick, setPick] = useState("");
  const [editing, setEditing] = useState(""),
    [draft, setDraft] = useState<Filters>(empty);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [limit, setLimit] = useState(12),
    [reps, setReps] = useState(false);
  const modes = [
    ...new Set(
      rows.filter((r) => r.exercise_id === first || r.exercise_id === second).map(modeFor),
    ),
  ];
  const mode = modes.includes(pick) ? pick : modes[0];
  const groups = compareRows(rows, contexts, first, second, mode, filters);
  const timed = mode === "time" || mode === "distance";
  const byReps = !timed && (reps || !groups.some((g) => g.some((r) => (r.weight ?? 0) > 0)));
  const suffix = byReps ? "reps" : mode === "time" ? "s" : mode === "distance" ? "m" : unit;
  const values = groups.map((g) => {
    const n = metric(g, byReps);
    return n == null ? null : timed || byReps ? n : displayKg(n, unit);
  });
  const points = groups
    .flatMap((g, i) =>
      values[i] == null
        ? []
        : [{ label: gymDay(g[0].date).slice(5).split("-").reverse().join("/"), value: values[i]! }],
    )
    .reverse();
  const last = points.at(-1),
    before = points.at(-2);
  const difference = last && before ? Number((last.value - before.value).toFixed(3)) : null;
  const fields = en
    ? { place: "Location", station: "Machine", variation: "Technique" }
    : { place: "Locatie", station: "Toestel", variation: "Uitvoering" };
  const options = (k: keyof Filters) =>
    Array.from(new Set([...contexts.values()].map((c) => c[k]).filter(Boolean)));
  function reset() {
    setFilters(empty);
    setEditing("");
    setLimit(12);
    setPick("");
    setStatus("");
    setReps(false);
  }
  async function save(s: Attempt, remove = false) {
    setBusy(true);
    setStatus("");
    const next = {
      session_id: s.session_id,
      exercise_id: s.exercise_id,
      place: draft.place.trim(),
      variation: draft.variation.trim(),
      station: draft.station.trim(),
    };
    const table = createClient().from("exercise_contexts");
    const { error } = await (remove
      ? table
          .delete()
          .eq("user_id", account)
          .eq("session_id", s.session_id)
          .eq("exercise_id", s.exercise_id)
      : table.upsert(
          { ...next, user_id: account },
          { onConflict: "user_id,session_id,exercise_id" },
        ));
    setBusy(false);
    if (error) {
      setStatus(en ? "Could not save. Try again." : "Opslaan mislukt. Probeer opnieuw.");
      return;
    }
    const updated = new Map(contexts);
    if (remove) updated.delete(keyFor(s));
    else updated.set(keyFor(s), next);
    setContexts(updated);
    setFilters(empty);
    setEditing("");
    setStatus(en ? "Saved" : "Opgeslagen");
  }
  return (
    <>
      <Link className="text-sm text-primary" href="/progress">
        ← {en ? "Progress" : "Voortgang"}
      </Link>
      <h1 className="text-3xl font-bold mt-3">
        {en ? "Compare performances" : "Prestaties vergelijken"}
      </h1>
      {!rows.length ? (
        <p className="my-4">
          {en ? "Complete a work set first." : "Rond eerst een training met werksets af."}
        </p>
      ) : (
        <>
          <p className="text-sm mt-2 mb-4 text-muted">
            {en
              ? "Tag each workout below to compare the same machine or technique. Warm-ups are excluded."
              : "Geef je trainingen hieronder een locatie en toestel. Zo vergelijk je dezelfde uitvoering, zonder opwarmsets."}
          </p>
          <div className="card-flat p-4 space-y-3">
            {[first, second].map((current, i) => (
              <label className="block text-sm" key={i}>
                {i ? (en ? "Also show" : "Ook tonen") : en ? "Exercise" : "Oefening"}
                <select
                  className="input mt-1 w-full"
                  value={current}
                  onChange={(ev) => {
                    reset();
                    if (!i) {
                      setFirst(ev.target.value);
                      setSecond("");
                    } else setSecond(ev.target.value);
                  }}
                >
                  {!!i && (
                    <option value="">{en ? "This exercise only" : "Alleen deze oefening"}</option>
                  )}
                  {[...names]
                    .filter(([id]) => !i || id !== first)
                    .map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                </select>
              </label>
            ))}
            {modes.length > 1 && (
              <select
                aria-label={en ? "Measurement" : "Meetwijze"}
                className="input"
                value={mode}
                onChange={(e) => {
                  setPick(e.target.value);
                  setReps(false);
                }}
              >
                {modes.map((m) => (
                  <option key={m} value={m}>
                    {m === "standard_side"
                      ? en
                        ? "Per side"
                        : "Per kant"
                      : labelFor(m as Mode, en)}
                  </option>
                ))}
              </select>
            )}
            <div className="grid gap-2 sm:grid-cols-3">
              {keys.map((k) => (
                <label key={k} className="text-xs text-muted">
                  {fields[k]}
                  <select
                    className="input mt-1"
                    value={filters[k]}
                    onChange={(e) => setFilters({ ...filters, [k]: e.target.value })}
                  >
                    <option value="">{en ? "All" : "Alles"}</option>
                    {[...new Set([...options(k), filters[k]])].filter(Boolean).map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {keys.some((k) => filters[k]) && (
              <button className="text-primary text-sm min-h-11" onClick={() => setFilters(empty)}>
                {en ? "Clear filters" : "Filters wissen"}
              </button>
            )}
          </div>
          <section className="card-flat p-4 my-4">
            <h2 className="font-semibold">
              {byReps
                ? en
                  ? "Most reps per set"
                  : "Meeste herhalingen per set"
                : timed
                  ? en
                    ? "Longest set"
                    : "Langste set"
                  : mode === "assisted"
                    ? en
                      ? "Lowest assistance"
                      : "Minste hulpgewicht"
                    : en
                      ? "Heaviest set"
                      : "Zwaarste set"}
            </h2>
            {!timed && groups.some((g) => g.some((s) => s.weight)) && (
              <button className="text-sm min-h-11 text-primary" onClick={() => setReps(!reps)}>
                {byReps
                  ? en
                    ? "Show weight"
                    : "Toon gewicht"
                  : en
                    ? "Show reps"
                    : "Toon herhalingen"}
              </button>
            )}
            {last && (
              <div className="flex flex-wrap items-center justify-between gap-2 my-3">
                <strong className="text-2xl tabular-nums">
                  {last.value} {suffix}
                </strong>
                {difference !== null && (
                  <div className="text-sm text-muted">
                    <span className="text-primary font-semibold">
                      {difference > 0 ? "+" : ""}
                      {difference} {suffix}
                    </span>{" "}
                    {en ? "vs previous" : "t.o.v. vorige"}
                  </div>
                )}
              </div>
            )}
            {points.length >= 2 ? (
              <LineChart points={points} unit={suffix} />
            ) : (
              <p className="text-sm text-muted mt-2">
                {groups.length
                  ? en
                    ? "Chart available from two workouts."
                    : "Grafiek vanaf twee metingen."
                  : en
                    ? "No matching sets."
                    : "Geen sets voor deze selectie."}
              </p>
            )}
          </section>
          <div role="status" className="text-sm text-primary">
            {status}
          </div>
          {groups.slice(0, limit).map((g, i) => {
            const s = g[0],
              key = keyFor(s),
              context = contexts.get(key);
            return (
              <section key={key} className="card-flat mb-3 p-4">
                <div className="flex items-start gap-2 justify-between">
                  <div className="min-w-0">
                    <span className="text-xs text-muted">{gymDay(s.date)}</span>
                    <h3 className="font-semibold break-words">{s.exercise_name}</h3>
                  </div>
                  <b className="text-primary shrink-0">
                    {values[i] ?? "—"} {suffix}
                  </b>
                </div>
                <p className="text-sm text-muted mt-1">
                  {g.map((x) => describeSet(x, unit, en)).join(" · ")}
                </p>
                {editing === key ? (
                  <form
                    className="mt-3 space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save(s);
                    }}
                  >
                    {keys.map((k) => (
                      <label key={k} className="block text-sm">
                        {fields[k]}
                        {k === "place" ? " *" : ""}
                        <input
                          className="input mt-1"
                          value={draft[k]}
                          placeholder={
                            k === "place"
                              ? en
                                ? "Gym or home"
                                : "Fitness of thuis"
                              : k === "station"
                                ? "A4"
                                : en
                                  ? "Paused"
                                  : "Met pauze"
                          }
                          maxLength={50}
                          required={k === "place"}
                          list={k}
                          onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                        />
                        <datalist id={k}>
                          {options(k).map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </datalist>
                      </label>
                    ))}
                    <div className="flex gap-3 flex-wrap items-center">
                      <button className="btn-primary px-4" disabled={busy || !draft.place.trim()}>
                        {en ? "Save" : "Bewaar"}
                      </button>
                      <button type="button" className="min-h-11" onClick={() => setEditing("")}>
                        {en ? "Cancel" : "Annuleren"}
                      </button>
                      {context && (
                        <button
                          className="text-danger min-h-11"
                          type="button"
                          disabled={busy}
                          onClick={() => save(s, true)}
                        >
                          {en ? "Remove labels" : "Labels wissen"}
                        </button>
                      )}
                    </div>
                  </form>
                ) : (
                  <button
                    className="text-left min-h-11 break-words w-full text-sm text-primary"
                    onClick={() => {
                      setStatus("");
                      setDraft(context ?? empty);
                      setEditing(key);
                    }}
                  >
                    {context
                      ? keys
                          .map((k) => context[k])
                          .filter(Boolean)
                          .join(" · ") + " ✎"
                      : en
                        ? "+ Add location and machine"
                        : "+ Locatie en toestel toevoegen"}
                  </button>
                )}
              </section>
            );
          })}
          {limit < groups.length && (
            <button className="btn-ghost w-full" onClick={() => setLimit(limit + 12)}>
              {en ? "Show more" : "Meer tonen"}
            </button>
          )}
        </>
      )}
    </>
  );
}

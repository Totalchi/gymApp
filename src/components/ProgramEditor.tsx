"use client";
import { useState } from "react";
import { CalendarRange, ChevronDown, Copy, Plus, Undo2 } from "lucide-react";
import { useLang } from "./LangProvider";
import { useUnit } from "./UnitProvider";
import { fromKg, toKg } from "@/lib/units";
import { shiftDay, trainingWeek } from "@/lib/training";
import { validProgram, weekIndex, type Program, type Week } from "@/lib/program";
import { saveProgram } from "@/app/routines/programActions";
import { prepare } from "@/lib/device";
import type { RoutineDayWithExercises } from "@/lib/types";
import { useRefresh } from "@/lib/useRefresh";

export function ProgramEditor({
  routine,
  today,
  days,
  program,
}: {
  routine: string;
  today: string;
  days: RoutineDayWithExercises[];
  program: Program | null;
}) {
  const en = useLang() === "en",
    unit = useUnit(),
    refreshPage = useRefresh();
  const [start, setStart] = useState(program?.start_day ?? trainingWeek(today)[0]);
  const entries = days.flatMap((d) => d.exercises);
  const [weeks, setWeeks] = useState<Week[]>(
    () =>
      program?.weeks.map((w) =>
        Object.fromEntries(
          Object.entries(w).filter(([id, v]) =>
            entries.some((e) => e.id === id && v.exercise_id === e.exercise_id),
          ),
        ),
      ) ?? [{}, {}, {}, {}],
  );
  const [revision, setRevision] = useState(program?.revision ?? null);
  const [selected, select] = useState(Math.max(0, weekIndex(program, today)));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<Week[] | null>(null);
  const [source, setSource] = useState(0);
  if (!entries.length) return null;
  const week = "Week";
  const date = (i: number) => shiftDay(start, 7 * i);
  const short = (s: string) => s.split("-").reverse().slice(0, 2).join("/");
  const active = weekIndex({ start_day: start, weeks, revision: revision ?? "" }, today);
  function change(next: Week[]) {
    setUndo(weeks);
    setWeeks(next);
    setMessage(en ? "Unsaved changes" : "Nog niet opgeslagen");
  }
  function update(id: string, exercise_id: string, key: "sets" | "weight", raw: string) {
    const next = { ...weeks[selected] };
    const entry = { ...next[id], exercise_id };
    if (raw === "") delete entry[key];
    else entry[key] = key === "weight" ? toKg(Number(raw), unit)! : Number(raw);
    if (entry.sets == null && entry.weight == null) delete next[id];
    else next[id] = entry;
    change(weeks.map((w, i) => (i === selected ? next : w)));
  }
  async function save() {
    if (busy || !validProgram(start, weeks)) {
      setMessage(
        en ? "Check the sets and weights in each week." : "Controleer sets en gewichten per week.",
      );
      return;
    }
    setBusy(true);
    try {
      const rev = await saveProgram(routine, start, weeks, revision);
      if (!rev) throw Error();
      setRevision(rev);
      setUndo(null);
      setMessage(en ? "Program saved" : "Programma opgeslagen");
      refreshPage();
      try {
        await prepare(true);
      } catch {
        setMessage(
          en
            ? "Saved online. Refresh your offline download before training offline."
            : "Online opgeslagen. Vernieuw de offline download voor je zonder internet traint.",
        );
      }
    } catch {
      setMessage(
        en
          ? "Could not save. Reload to check the latest program."
          : "Niet opgeslagen. Herlaad om het laatste programma te bekijken.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="card-flat mb-4 group">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 p-4">
        <CalendarRange size={22} className="shrink-0 text-primary" />
        <span className="grow font-bold">
          {en ? "Multi-week program" : "Meerweekse planning"}
          <span className="block text-xs font-normal text-muted">
            {!revision
              ? en
                ? "Set targets for 1 to 12 weeks"
                : "Plan 1 tot 12 weken"
              : active < 0
                ? en
                  ? "Base routine active"
                  : "Basisschema actief"
                : week + " " + (active + 1) + " / " + weeks.length}
          </span>
        </span>
        <ChevronDown size={18} />
      </summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="px-4 pb-4"
      >
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <p className="text-sm text-muted">
            {en
              ? "Leave fields empty to follow your base routine. Weekly weights take priority for regular sets. After the last week you return to your base routine."
              : "Laat velden leeg om je basisschema te volgen. Weekgewichten krijgen voorrang bij gewone sets. Na de laatste week volg je weer je basisschema."}
          </p>
          <label className="block text-sm font-medium">
            {en ? "First Monday" : "Eerste maandag"}
            <input
              type="date"
              required
              className="input mt-1 min-h-11 w-full min-w-0"
              value={start}
              onChange={(e) => {
                if (e.target.value) {
                  setStart(trainingWeek(e.target.value)[0]);
                  setMessage(
                    en ? "Starts on Monday · unsaved" : "Start op maandag · nog niet opgeslagen",
                  );
                }
              }}
            />
          </label>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {weeks.map((w, i) => (
              <button
                type="button"
                className={
                  "min-h-14 rounded-xl py-1 text-sm font-semibold " +
                  (selected === i ? "bg-primary text-primary-fg" : "bg-surface2")
                }
                key={i}
                aria-pressed={i === selected}
                aria-label={week + " " + (i + 1)}
                onClick={() => {
                  select(i);
                  setSource(Math.max(0, i - 1));
                }}
              >
                {week} {i + 1}
                {Object.keys(w).length > 0 ? " •" : ""}
                <span className="block text-xs font-normal">
                  {short(date(i))}
                  {active === i ? (en ? " · Now" : " · Nu") : ""}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="btn-ghost inline-flex min-h-11 items-center gap-1 px-2 text-sm disabled:opacity-40"
              type="button"
              disabled={weeks.length >= 12}
              onClick={() => {
                change([...weeks, {}]);
                setSource(selected);
                select(weeks.length);
              }}
            >
              <Plus size={15} />
              {en ? "Add week" : "Week erbij"}
            </button>
            {weeks.length > 1 && (
              <button
                type="button"
                className="min-h-11 text-xs text-muted"
                onClick={() => {
                  change(weeks.slice(0, -1));
                  select(Math.min(selected, weeks.length - 2));
                  setSource(0);
                }}
              >
                {en ? "Remove last week" : "Laatste week weg"}
              </button>
            )}
            {undo && (
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-1 text-sm text-primary"
                onClick={() => {
                  setWeeks(undo);
                  select(Math.min(undo.length - 1, selected));
                  setSource(0);
                  setUndo(null);
                }}
              >
                <Undo2 size={16} />
                {en ? "Undo" : "Ongedaan maken"}
              </button>
            )}
          </div>
          {weeks.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface2 p-2 text-sm">
              <select
                className="input min-h-11 grow"
                aria-label={en ? "Copy from" : "Kopieer van"}
                value={source}
                onChange={(e) => setSource(Number(e.target.value))}
              >
                {weeks.map((_, i) => (
                  <option value={i} key={i}>
                    {week} {i + 1}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={source === selected}
                className="inline-flex min-h-11 items-center gap-1 px-1 font-semibold text-primary disabled:opacity-40"
                onClick={() =>
                  change(weeks.map((w, i) => (i === selected ? { ...weeks[source] } : w)))
                }
              >
                <Copy size={15} />
                {en ? "Copy to" : "Kopieer naar"} {week.toLowerCase()} {selected + 1}
              </button>
            </div>
          )}
          {days
            .filter((d) => d.exercises.length)
            .map((d) => (
              <div key={d.id}>
                <h3 className="font-bold">{d.name}</h3>
                <div className="mt-1 grid grid-cols-[minmax(0,1fr)_3.6rem_4.6rem] gap-2 text-center text-xs text-muted">
                  <span className="text-left">
                    {week} {selected + 1}
                  </span>
                  <span>Sets</span>
                  <span>{unit}</span>
                </div>
                {d.exercises.map((e) => {
                  const name = e.exercise?.name ?? e.exercise_id;
                  const current = weeks[selected][e.id];
                  return (
                    <div
                      key={e.id}
                      className="mt-1 grid grid-cols-[minmax(0,1fr)_3.6rem_4.6rem] items-center gap-2 border-t border-line pt-2"
                    >
                      <span className="break-words text-sm">
                        {name}
                        <span className="block text-xs text-muted">
                          {e.reps}
                          {e.reps_max ? "–" + e.reps_max : ""} reps
                        </span>
                      </span>
                      <input
                        aria-label={name + " sets"}
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="50"
                        className="input min-h-11 min-w-0 px-1 text-center"
                        value={current?.sets ?? ""}
                        placeholder={String(e.sets)}
                        onChange={(ev) => update(e.id, e.exercise_id, "sets", ev.target.value)}
                      />
                      <input
                        aria-label={name + " " + unit}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={fromKg(5000, unit)!}
                        step="any"
                        className="input min-h-11 min-w-0 px-1 text-center"
                        value={fromKg(current?.weight ?? null, unit) ?? ""}
                        placeholder={String(fromKg(e.weight, unit) ?? "–")}
                        onChange={(ev) => update(e.id, e.exercise_id, "weight", ev.target.value)}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
          <button type="submit" className="btn-primary min-h-12 w-full">
            {busy ? "…" : en ? "Save program" : "Programma opslaan"}
          </button>
        </fieldset>
        <p role="status" className="mt-2 text-sm text-muted">
          {message}
        </p>
      </form>
    </details>
  );
}

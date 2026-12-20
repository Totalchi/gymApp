"use client";
import { useEffect, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { suggestProgression } from "@/lib/progression";
import { warmups } from "@/lib/liftTools";
import type { SetRow } from "@/lib/setEntry";
import { useLang } from "./LangProvider";
import { LiftHistory } from "./LiftHistory";
import { useUnit } from "./UnitProvider";

export type LiftPrefs = { note?: string; step?: number; top?: boolean; ratios?: string };
export function LiftTools({
  owner,
  exerciseId,
  before,
  rows,
  previous,
  target,
  planned,
  step,
  prefs,
  change,
  add,
  editing,
}: {
  owner: string;
  exerciseId: string;
  before: string;
  rows: SetRow[];
  previous: { weight: number | null; reps: number | null }[];
  target: string | null;
  planned?: number;
  step: number;
  prefs: LiftPrefs;
  change: (p: LiftPrefs) => void;
  add: (sets: SetRow[]) => void;
  editing: boolean;
}) {
  const en = useLang() === "en",
    unit = useUnit();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const work = rows.filter((s) => s.setType === "normal");
  const first = Number(work[0]?.weight || 0);
  const ratios = prefs.ratios ?? "40 60 80";
  const warm = warmups(first, step, ratios);
  const high = Number(target?.split("-").at(-1));
  const amount = planned ?? work.length;
  const advice =
    !editing && high > 0 && amount > 0
      ? suggestProgression(
          previous,
          { repHigh: high, repLow: null },
          step,
          prefs.top ? "top" : "all",
          amount,
        )
      : null;
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(""), 3000);
    return () => clearTimeout(id);
  }, [message]);
  return (
    <>
      <button
        type="button"
        className="lift-tools-toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <SlidersHorizontal size={15} />
        <span className="min-w-0 flex-1 text-left">
          {advice?.kind === "up" ? (
            <strong className="text-success">
              {en ? "Next step" : "Volgende stap"} · {advice.weight} {unit} (+{step})
            </strong>
          ) : advice ? (
            <>
              {en ? "Keep building reps" : "Eerst herhalingen opbouwen"} · {target}
            </>
          ) : en ? (
            "Notes & warm-up"
          ) : (
            "Notitie en opwarming"
          )}
          {prefs.note && !open && (
            <span className="mt-1 block whitespace-pre-wrap break-words text-sm text-fg">
              {prefs.note}
            </span>
          )}
        </span>
        <ChevronDown className={open ? "rotate-180" : ""} size={16} />
      </button>
      {open && (
        <div className="space-y-3 border-b border-line bg-canvas/40 p-3 text-sm">
          {target && !editing && (
            <>
              <label className="block font-semibold">
                {en ? "Progression" : "Gewichtsadvies"}
                <select
                  className="input mt-1 min-h-11"
                  value={prefs.top ? "top" : "all"}
                  onChange={(e) => change({ top: e.target.value === "top" })}
                >
                  <option value="all">{en ? "Equal working sets" : "Gelijke werksets"}</option>
                  <option value="top">
                    {en ? "Heaviest sets only" : "Alleen de zwaarste sets"}
                  </option>
                </select>
              </label>
              <p className="text-muted">
                {prefs.top
                  ? en
                    ? "Count only the heaviest sets."
                    : "Alleen de zwaarste sets tellen mee."
                  : en
                    ? "Complete at least " + amount + " sets at the same weight."
                    : "Haal minstens " + amount + " werksets met hetzelfde gewicht."}{" "}
                {en ? "Increase by" : "Verhoog met"} {step} {unit}{" "}
                {en ? "when each reaches" : "zodra elke set"} {high}{" "}
                {en ? "reps." : "herhalingen haalt."}
              </p>
              {!!previous.length && (
                <p>
                  {en ? "Last time" : "Vorige keer"} ·{" "}
                  {previous
                    .map((p) => (p.weight ? p.weight + " × " : "") + (p.reps ?? "–"))
                    .join("  /  ")}
                </p>
              )}
            </>
          )}
          <LiftHistory owner={owner} exerciseId={exerciseId} before={before} />
          <label className="block font-semibold">
            {en ? "Pinned on this device" : "Vaste notitie op dit toestel"}
            <input
              className="input mt-1"
              maxLength={240}
              placeholder={en ? "Seat 4, backrest 2" : "Stoel 4, rugsteun 2"}
              value={prefs.note ?? ""}
              onChange={(e) => change({ note: e.target.value })}
            />
          </label>
          {!editing && (
            <>
              <label className="block font-semibold">
                {en ? "Warm-up percentages" : "Opwarming in procenten"}
                <input
                  className="input mt-1"
                  maxLength={32}
                  placeholder="40 60 80"
                  value={ratios}
                  onChange={(e) => change({ ratios: e.target.value })}
                />
              </label>
              <p className="text-muted">
                {!first
                  ? en
                    ? "Enter your first work weight."
                    : "Vul je eerste werkgewicht in."
                  : !warm.length
                    ? en
                      ? "Use increasing percentages below 100."
                      : "Kies oplopende percentages onder 100."
                    : (en ? "Rounded to" : "Afgerond op") +
                      " " +
                      step +
                      " " +
                      unit +
                      " · " +
                      warm.map((s) => s.weight).join(" → ") +
                      " " +
                      unit}
              </p>
              <button
                type="button"
                disabled={!warm.length}
                className="btn-ghost w-full"
                onClick={() => {
                  add(warm);
                  setOpen(false);
                  setMessage(en ? "Warm-ups added" : "Opwarming toegevoegd");
                }}
              >
                {en ? "Add warm-up series" : "Opwarmreeks toevoegen"}
              </button>
            </>
          )}
        </div>
      )}
      {message && (
        <p role="status" className="p-2 text-center text-xs text-success">
          {message}
        </p>
      )}
    </>
  );
}
